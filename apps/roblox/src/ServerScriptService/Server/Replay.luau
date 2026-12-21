local J=require("../Fury/shared/js")
local sim=require("../Fury/shared/game_def").furySim
local source=require("../Fury/shared/games_fury_src_ui_selection")
local powerAvailable=require("../Fury/shared/game_types_footwork").powerAvailable
local chords=require("../Fury/shared/game_footwork").CHORD_TICKS
local bribe=require("../Fury/shared/game_gear_loot").nextBribe
local Attempt=require("../Fury/bank/Attempt")
local Wire=require("../Fury/bank/Wire")
local Store=require("./Store")
local Replay={}
Replay.__index=Replay

-- Modes are requests. Only the server selects the seed, save, perks and attempt.
function Replay.mode(request,save)
    if request=="continue" then return if not J.nilish(save.run) then request else nil end
    if request=="fresh" or request=="challenge" or request=="stroke" then return request end
    if type(request)~="table" or getmetatable(request)~=nil then return nil end
    for k in pairs(request) do if k~="freeLevel" then return nil end end
    local n=request.freeLevel
    if not J.safe(n) or n<1 or n>source.FREE_PLAY_LIMIT then return nil end
    return {freeLevel=n}
end
function Replay.issue(user,id,request,save,seed,now,revision,content)
    local mode=assert(Replay.mode(request,save),"Invalid start")
    assert(J.safe(seed),"Invalid seed")
    return {
        user=user,id=id,plan=source.planRun(mode,save,seed),save=save,
        rules=sim.rules,content=content,started=now,revision=revision,
    }
end
function Replay.new(ticket)
    local state,out=Attempt.open(ticket,ticket.save)
    return setmetatable({
        state=state,ticket=ticket,save=ticket.save,attempt=1,ack=0,tick=0,head=1,
        out=out,batch=J.new(0),predicted=1,received=0,through=0,total=0,
        pending={},writes={},version=ticket.revision,receipt=0,
    },Replay)
end

function Replay:accept(user,p,now)
    if self.problem or user~=self.ticket.user or self.received-self.ack>=Wire.backlog then return false end
    if not Wire.valid(p,self.ticket.id,self.received+1,self.predicted,self.through) then return false end
    local total=self.total+p[5]-self.through
    if total>math.ceil((now-self.ticket.started)*sim.hz)+2 then return false end
    if p[8]~="step" then
        if now-(self.lastRestart or -math.huge)<0.15 then return false end
        self.lastRestart=now
        self.predicted+=1
        self.through=0
    else
        self.through=p[5]
    end
    self.total=total
    self.received+=1
    self.pending[self.received]={packet=p,index=1,receipt=1,changes={}}
    return true
end

local function validEdge(self,action)
    if action=="P" or (type(action)=="table" and action.key=="P") then
        if not powerAvailable(self.state.stop) then return false end
    end
    if action=="X" then
        local cost=bribe(self.state)
        return not J.nilish(cost) and self.state.tally.coins>=cost.cost
    end
    if type(action)=="table" and action.pick~=nil then
        return self.state.phase=="pick" and self.state.offer[action.pick]~=nil
    end
    if type(action)=="table" then
        if self.state.phase=="demolition" or not powerAvailable(self.state.stop) then return false end
        if action.held~=self.prior or self.tick-self.previousTick>chords then return false end
        -- InputChords.roll consumes the pair. A third edge must start a new one.
        self.prior=nil
    elseif action=="cancel" or action=="sUp" then
        if action=="cancel" then self.prior=nil end
    else
        self.prior=if action=="sDown" then "S" else action
        self.previousTick=self.tick
    end
    return true
end
local function take(self,batch)
    J.resize(self.batch,0)
    local rows=batch.packet[6]
    local shop=false
    while rows[batch.index] and rows[batch.index][1]==self.tick do
        local action=Wire.decode(rows[batch.index][2])
        if not validEdge(self,action) then return false end
        if action=="X" or (type(action)=="table" and action.pick~=nil) then
            if shop then return false end
            shop=true
        end
        J.push(self.batch,action)
        batch.index+=1
    end
    return true
end
local function check(self,batch)
    local rows=batch.packet[7]
    for _,event in J.iter(self.out) do
        local witness,changed=Attempt.settle(self,event)
        if witness then
            local receipt=rows[batch.receipt]
            if not receipt or receipt[1]~=self.tick or receipt[2]~=witness then return false end
            batch.receipt+=1
            if changed then table.insert(batch.changes,self.save) end
        end
    end
    local nextReceipt=rows[batch.receipt]
    return not nextReceipt or nextReceipt[1]>self.tick
end
local function enqueue(self,save,attempt)
    self.receipt+=1
    local id=self.ticket.id.."-"..attempt.."-"..self.receipt
    local row=Store.transaction({rev=self.version},id,save)
    table.insert(self.writes,row)
    self.version=row.rev
end

-- A departing client cannot supply elapsed time. Only the settled simulation can.
function Replay:park()
    if self.problem or self.ack~=self.received or #self.writes>0 then return false end
    if not Attempt.park(self) then return false end
    enqueue(self,self.save,self.attempt)
    return true
end

local function finish(self,batch)
    local op=batch.packet[8]
    if op~="step" then
        if op~=Attempt.allowed(self.state) then return false end
        if op=="restart" and Attempt.park(self) then table.insert(batch.changes,self.save) end
        self.state,self.out=Attempt.open(self.ticket,self.save,self.state)
        self.attempt+=1
        self.tick=0
        self.prior=nil
    end
    if #self.writes+#batch.changes>8 then return false end
    for _,save in ipairs(batch.changes) do enqueue(self,save,batch.packet[3]) end
    self.ack+=1
    self.pending[self.ack]=nil
    return true
end
function Replay:drain(budget)
    local count=0
    while not self.problem and self.ack<self.received and count<budget do
        local batch=self.pending[self.ack+1]
        local last=batch.packet[5]
        if self.tick<last then
            if self.state.phase=="dead" then self.problem="past death" break end
            self.tick+=1
            if not take(self,batch) then self.problem="invalid command" break end
            J.resize(self.out,0)
            sim.step(self.state,self.batch,self.out)
            count+=1
            if not check(self,batch) then self.problem="checkpoint mismatch" break end
        end
        if self.tick==last and not finish(self,batch) then self.problem="invalid settlement" break end
    end
    return count
end
return Replay
