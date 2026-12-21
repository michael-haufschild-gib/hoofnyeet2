local J=require("../shared/js")
local Runner=require("../shared/core_runner").Runner
local sim=require("../shared/game_def").furySim
local Input=require("../shared/games_fury_src_input")
local powerAvailable=require("../shared/game_types_footwork").powerAvailable
local platform=require("../shared/packages_platform_src_chords")
local command=require("../shared/games_fury_src_game").furyCommand
local Attempt=require("../bank/Attempt")
local Wire=require("../bank/Wire")
local Match={}
Match.__index=Match

local function fresh(self,now)
    self.now=now
    self.renderS=nil
    self.rebased=false
    self.chords.clear()
    self.mirrors.clear()
    self.held={}
    self.awaiting=false
    self.attempt+=1
    self.first=1
    self.deadAt=nil
    local s,out=Attempt.open(self.ticket,self.save,self.state)
    self.state=s
    self.run=Runner(sim,s,{clock=self.clock,log=self.writer,stall="play-on"})
    self.tick(0,out,s)
end
local function writer(self)
    return {
        input=function(tick,action)
            if self.broken then return end
            if #self.edges>=4*Wire.edges then self.broken=true return end
            table.insert(self.edges,{tick,Wire.encode(action)})
        end,
        stepped=function() end,
    }
end
local function receive(self,tick,events,state)
    for _,event in J.iter(events) do
        local stamp=Attempt.settle(self,event)
        if stamp and not self.broken then table.insert(self.marks,{tick,stamp}) end
        if self.observe then self.observe(state,event,tick) end
    end
    if state.phase=="dead" then
        self.deadAt=self.now
        self.run.pause("user")
    end
    if state.phase~="pick" or events.length>0 then self.awaiting=false end
    if self.score then
        local ok,reason=pcall(self.score.tick,self.score,tick,events,state)
        if not ok then self.score.failed=tostring(reason) self.score=nil end
    end
end

function Match.new(ticket,now,observe,score)
    local self=setmetatable({
        ticket=ticket,save=ticket.save,observe=observe,score=score,
        edges={},marks={},seq=0,attempt=0,offset=0,broken=false,
    },Match)
    local pairs=table.clone(Input.FURY_CHORDS)
    pairs.active=function() return self.state.phase~="demolition" and powerAvailable(self.state.stop) end
    self.chords=platform.InputChords(pairs)
    self.mirrors=platform.ControllerMirrors()
    self.clock={
        now=function() return self.now-self.offset end,
        at=function(stamp) return stamp/1000-self.offset end,
        rebase=function(seconds) self.offset=self.now-seconds end,
    }
    self.tick=function(tick,events,state) receive(self,tick,events,state) end
    self.writer=writer(self)
    fresh(self,now)
    return self
end
function Match:frame(now)
    self.now=now
    local frame=self.run.frame(self.tick)
    if self.score then
        self.renderS=frame.ctx.renderTime
        if frame.stall~="none" then self.rebased=true end
    end
    return frame
end
function Match:down(id,key,now,device)
    if self.run.paused or self.held[id] or self.state.phase=="pick" then return end
    if self.state.phase=="demolition" and key~="L" and key~="R" then return end
    if key=="P" and not powerAvailable(self.state.stop) then return end
    self.held[id]=key
    local at=now*1000
    if device and self.mirrors.mirrored(device,key,at) then return end
    local interruption=self.chords.interruption(at)
    if interruption then self.run.input(interruption,at) end
    self.run.input(self.chords.press(id,if key=="S" then "sDown" else key,at),at)
end
function Match:up(id,now,cancelled)
    self.held[id]=nil
    local edge=self.chords.release(id,cancelled)
    if edge and not self.run.paused then self.run.input(edge,now*1000) end
end
function Match:clear(now)
    table.clear(self.held)
    self.mirrors.clear()
    local edge=self.chords.clear()
    if edge and not self.run.paused then self.run.input(edge,now*1000) end
end
function Match:pause()
    if self.deadAt or self.run.paused or self.awaiting then return end
    self.run.pause("user")
    self:clear(self.now)
end
function Match:resume(now)
    if self.deadAt or not self.run.paused then return end
    self.now=now
    self.run.resume("cancel")
end
function Match:choose(index)
    if self.run.paused or self.awaiting or self.state.phase~="pick" then return end
    if index and not self.state.offer[index] then return end
    self.awaiting=true
    self.run.input(command(if index then {type="pick",index=index} else {type="reroll"}),J.null)
end
local function take(rows,last)
    local sent={}
    local kept={}
    for _,item in ipairs(rows) do
        table.insert(if item[1]<=last then sent else kept,item)
    end
    return sent,kept
end
function Match:send(op)
    if self.broken then return nil end
    local first=self.first
    local last=math.min(self.run.tick,first+Wire.window-1)
    if not op and last<first then return nil end
    if op and last~=self.run.tick then return nil end
    self.seq+=1
    self.first=last+1
    local edges,marks
    edges,self.edges=take(self.edges,last)
    marks,self.marks=take(self.marks,last)
    if #edges>Wire.edges then self.broken=true return nil end
    return {self.ticket.id,self.seq,self.attempt,first,last,edges,marks,op or "step"}
end
function Match:restart(now)
    local op=Attempt.allowed(self.state)
    if not op then return nil end
    local batch=self:send(op)
    if not batch and not self.broken then return nil end
    if op=="restart" then Attempt.park(self) end
    fresh(self,now)
    return batch
end
return Match
