local J=require("../Fury/shared/js")
local Codec=require("../Fury/bank/Codec")
local Replay=require("./Replay")
local Store=require("./Store")
local Authority={closeSeconds=15}
Authority.__index=Authority

function Authority.new(user,storage,library,emit)
    return setmetatable({user=user,storage=storage,content=library.release,emit=emit,
        retryAt=0,delay=1,credits=40},Authority)
end

local function reply(self,tag,data)
    if not self.closing then self.emit(tag,data) end
end
local function profile(self)
    if self.profile and not self.stale then reply(self,"profile",Codec.pack(self.profile.save))
    else reply(self,"blocked") end
end
local function lose(self)
    self.broken=true
    reply(self,"lost")
end
local function reject(self)
    table.clear(self.host.writes)
    if self.leaving then self.broken=true else lose(self) end
end
local function accept(self,p,now)
    local host=self.host
    if not host or self.leaving or self.broken then return false end
    if type(p)~="table" or p[1]~=host.ticket.id then return false end
    if J.safe(p[2]) and p[2]<=host.received then
        reply(self,"ack",{host.ticket.id,host.ack})
        return true
    end
    if not host:accept(self.user,p,now) then lose(self) return false end
    return true
end
local function start(self,mode)
    if self.mode or self.host or self.stale or not self.profile or self.reading or self.busy then return false end
    self.mode=Replay.mode(mode,self.profile.save)
    if not self.mode then return false end
    return true
end
function Authority:command(tag,arg,now)
    if self.closing or type(tag)~="string" then return false end
    self.credits=math.min(40,self.credits+30*(now-(self.time or now)))
    self.time=now
    if self.credits<1 then return false end
    self.credits-=1
    if tag=="input" then return accept(self,arg,now) end
    if tag=="start" then return start(self,arg) end
    if tag=="leave" and self.host then self.leaving=true return true end
    if tag=="read" and not self.mode and not self.busy then
        if self.host and not self.broken then return false end
        if self.host and #self.host.writes~=0 then self.leaving=true return true end
        if self.reading then return true end
        if self.storage.durable and self.readAfter and now<self.readAfter then
            reply(self,"blocked")
            return false
        end
        self.host=nil
        self.reading=true
        self.broken=false
        return true
    end
    return false
end

function Authority:start(id,seed,now)
    if not self.mode then return end
    local snap=self.profile
    local ticket=Replay.issue(self.user,id,self.mode,snap.save,seed,now,snap.rev,self.content)
    self.host=Replay.new(ticket)
    self.mode=nil
    self.broken=false
    reply(self,"ticket",Codec.pack(ticket))
end
local function read(self,operation)
    local ok,snap=pcall(Store.read,self.storage,self.user)
    if operation.cancelled then return end
    local last=self.profile
    if ok and last and (snap.rev<last.rev or snap.rev==last.rev and snap.id~=last.id) then ok=false end
    self.inflight=nil
    self.reading=false
    self.stale=not ok
    if ok then self.profile=snap end
    profile(self)
end
-- Merge only full, consecutive server snapshots waiting for the same backend.
local function transaction(self)
    local rows=self.host.writes
    local count=#rows
    local latest=table.clone(rows[count])
    latest.before=rows[1].before
    assert(latest.rev-latest.before==count)
    return {delta=latest,size=count,prior=self.profile}
end
local function write(self,now,commit)
    local result,record=Store.commit(self.storage,self.user,commit.delta,commit)
    if commit.cancelled then return end
    if result=="retry" then
        self.retryAt=now+self.delay
        self.delay=math.min(self.delay*2,12)
        return
    end
    self.inflight=nil
    self.retryAt=0
    self.delay=1
    self.stale=record==nil
    if record then self.profile=record end
    if result=="duplicate" or result=="accepted" then
        for _=1,commit.size do table.remove(self.host.writes,1) end
    else
        reject(self)
    end
end
function Authority:wantsIO(now)
    if self.busy then return false end
    if self.reading then return true end
    return self.host~=nil and #self.host.writes>0 and now>=self.retryAt
end
function Authority:io(now,available)
    if not available or not self:wantsIO(now) then return end
    self.busy=true
    local operation=self.inflight or (if self.reading then {} else transaction(self))
    self.inflight=operation
    operation.untilTime=operation.untilTime or now+20
    if self.reading then
        self.readAfter=now+1
        read(self,operation)
    else write(self,now,operation) end
    if not operation.cancelled then self.busy=false end
end

local function retire(self)
    local host=self.host
    if self.busy or not self.leaving then return end
    if host and (not self.broken and host.ack<host.received or #host.writes>0) then return end
    if host and not self.broken and host:park() then return end
    self.host=nil
    self.leaving=false
    self.broken=false
    if self.closing then self.done=true else profile(self) end
end
-- A late callback cannot bank an expired proposal or replace a later successful read.
local function expire(self)
    if self.inflight then self.inflight.cancelled=true end
    self.inflight=nil
    self.busy=false
    self.stale=true
    self.retryAt,self.delay=0,1
    if self.host then
        reject(self)
    else
        self.reading=false
        profile(self)
    end
end
function Authority:advance(limit,now)
    if self.done then return 0 end
    if now and self.departAt and now>=self.departAt then
        retire(self)
        if not self.done then expire(self) end
    elseif now and self.inflight and now>=self.inflight.untilTime then
        expire(self)
    end
    local host=self.host
    local used=0
    if host and not self.broken then
        local before=host.ack
        used=host:drain(limit)
        if host.problem then lose(self)
        elseif host.ack~=before then reply(self,"ack",{host.ticket.id,host.ack}) end
    end
    retire(self)
    return used
end
function Authority:close(now)
    self.closing=true
    if now then self.departAt=now+Authority.closeSeconds end
    self.leaving=true
    self.mode=nil
    if self.reading and self.inflight then
        self.inflight.cancelled=true
        self.inflight=nil
        self.busy=false
    end
    self.reading=false
    retire(self)
end
return Authority
