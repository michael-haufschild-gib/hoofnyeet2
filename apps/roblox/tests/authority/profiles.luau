local Store=require("../work/cli/Server/Store")
local Authority=require("../work/cli/Server/Authority")
local Match=require("../work/cli/Fury/kiln/Match")
local C=require("../work/cli/Fury/bank/Codec")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE

-- An UpdateAsync transform can run again against a newer value, even after proposing a write.
local function receipts()
    local memory=Store.memory()
    local before=Store.read(memory,5)
    local row=Store.transaction(before,"run-1-1",before.save)
    assert(Store.commit(memory,5,row)=="accepted")
    before.save.coins=7
    local collision=Store.transaction(before,row.id,before.save)
    assert(Store.commit(memory,5,collision)=="conflict","same receipt, different award")
    local prior=Store.read(memory,5)
    local change=Store.transaction(prior,"run-2-2",before.save)
    local current=memory:read("fury-5")
    local db={}
    function db:update(_,transform)
        assert(transform(current).rev==2)
        return transform(self.newer)
    end
    local function blocked(key,value)
        db.newer=table.clone(current)
        db.newer[key]=value
        local status,latest=Store.commit(db,5,change)
        assert(status=="blocked" and not latest,"stale proposal survived "..key)
    end
    blocked("version",Save.version+1)
    blocked("format",2)
    blocked("data",C.pack({coins=4,best=0}))
    blocked("id","")
    blocked("rev",0)
    blocked("unknown",false)
    function db:update(_,transform) return transform(nil) end
    local status,deleted=Store.commit(db,5,change)
    assert(status=="blocked" and not deleted,"missing saved revision became a new profile")
    function db:update(_,transform)
        assert(transform(current).rev==2)
        return self.reply
    end
    for _,reply in ipairs({current,{},false,db.newer}) do
        db.reply=reply
        local status,ack=Store.commit(db,5,change)
        assert(status=="retry" and not ack,"unconfirmed receipt")
    end
    local malformed=table.clone(change)
    malformed.data=C.pack({best=0,coins=7})
    assert(Store.commit(memory,5,malformed)=="blocked")
    assert(Store.read(memory,5).save.coins==0)
end
receipts()

local function migrations()
    local old=require("../work/migrations")
    local J=require("../work/cli/Fury/shared/js")
    local key=require("../work/cli/Fury/shared/Native").key
    local db=Store.memory()
    for _,pair in J.iter(old.examples) do
        local version=pair.raw.version
        local body={format=1,id="old",rev=1,version=version,data=C.pack(pair.raw.data)}
        db:update("fury-"..version,function() return body end)
        local record=Store.read(db,version)
        assert(key(record.save)==key(pair.expected) and record.rev==1)
        assert(db:read("fury-"..version).version==version,"load rewrote an older profile")
        local receipt=Store.transaction(record,"won",record.save)
        assert(Store.commit(db,version,receipt,{prior=record})=="accepted")
        assert(Store.read(db,version).rev==2 and db:read("fury-"..version).version==Save.version)
    end
end
migrations()

local Profiles=require("../work/cli/Server/Profiles")
local Double=require("./profile-service")
local function setup()
    local config,world,service,types,factory=Double.new()
    return function() return Profiles.open(config,world,types,factory) end,service,config,world
end

local function consent()
    local open,service,config,world=setup()
    config.PrivateTestProfiles,config.TestUniverseId=nil,nil
    local memory=open()
    local empty=Store.read(memory,-1)
    assert(Store.commit(memory,-1,Store.transaction(empty,"offline",empty.save))=="accepted")
    assert(Store.read(memory,-1).rev==1 and Store.read(open(),-1).rev==0)
    local function denied()
        local db=open()
        assert(not pcall(Store.read,db,12))
        assert(Store.commit(db,12,Store.transaction(empty,"untrusted",empty.save))~="accepted")
        assert(service.calls==0 and world.contacts==0)
    end
    config.PrivateTestProfiles=true
    denied()
    config.TestUniverseId=80
    denied()
    config.TestUniverseId,world.GameId=0,0
    denied()
    config.TestUniverseId,world.GameId,world.studio=82,82,false
    denied()
    world.studio,config.PrivateTestProfiles=true,"true"
    denied()
    config.PrivateTestProfiles=true
    local db=open()
    assert(not pcall(Store.read,db,-1) and service.calls==0)
    service.denied=true
    assert(not pcall(Store.read,db,12) and service.calls==1)
    service.denied=false
    assert(Store.read(db,12).rev==0 and service.calls==2)
end
consent()

local function budgets()
    local open,service=setup()
    local db,other=open(),open()
    local empty=Store.read(db,71)
    empty.save.daily={day="2026-12-06",score=410}
    local first=Store.transaction(empty,"won",empty.save)
    for _,kind in ipairs({9,10}) do
        service.budget[kind]=0
        assert(Store.commit(db,71,first)=="retry" and service.writes==0)
        if kind==9 then assert(not pcall(Store.read,db,71) and service.reads==1) end
        service.budget[kind]=12
    end
    service.outage=true
    assert(Store.commit(db,71,first)=="retry" and service.writes==0)
    service.outage=false
    service.budget[10]=1
    service.hangWrite=true
    local waiting=coroutine.create(function()
        assert(Store.commit(db,71,first)=="accepted")
    end)
    assert(coroutine.resume(waiting) and service.writes==1 and service.changes==0)
    assert(Store.commit(db,72,first)=="retry" and service.writes==1)
    service.hangWrite=false
    assert(coroutine.resume(waiting) and service.changes==1)
    local info=service.info["fury-71"]
    assert(info:GetUserIds()[1]==71 and #info:GetUserIds()==1)
    info:GetMetadata().mark=99
    local nextSave=Store.read(other,71)
    assert(nextSave.rev==1 and nextSave.save.daily.score==410)
    nextSave.save.coins=15
    local later=Store.transaction(nextSave,"won-again",nextSave.save)
    service.lostAck=true
    assert(Store.commit(other,71,later)=="retry" and service.changes==2)
    service.lostAck=false
    assert(Store.commit(other,71,later)=="duplicate" and service.changes==2)
    assert(Store.commit(db,71,first)=="conflict" and service.changes==2)
    assert(Store.read(db,71).save.coins==15 and Store.read(db,72).rev==0)
    assert(service.info["fury-71"]:GetMetadata().mark==99)
    service.info["fury-72"]=info
    service.data["fury-72"]=service.data["fury-71"]
    assert(not pcall(Store.read,db,72))
    assert(Store.commit(db,72,later)~="accepted" and service.changes==2)
    service.data["fury-71"].version+=1
    assert(not pcall(Store.read,db,71))
    assert(Store.commit(db,71,later)=="blocked" and service.changes==2)
end
budgets()

local function player(db,user)
    local inbox={}
    local host=Authority.new(user,db,{release="private"},function(tag,value)
        inbox.tag,inbox.value=tag,value
        inbox.count=(inbox.count or 0)+1
    end)
    assert(host:command("read",nil,0))
    host:io(0,true)
    return host,inbox
end
local function start(host,inbox,id)
    assert(inbox.tag=="profile" and host:command("start","fresh",2))
    host:start(id,7,2)
    assert(inbox.tag=="ticket")
    return Match.new(C.unpack(inbox.value),2)
end

-- Use real stamped batches. No client save or award is supplied to the authority.
local function race()
    local open,service=setup()
    local db=open()
    service.unavailable=true
    local host,inbox=player(db,73)
    assert(inbox.tag=="blocked" and not host:command("start","fresh",0))
    assert(service.writes==0 and service.reads==1)
    service.unavailable=false
    for i=1,8 do host:command("read",nil,i*0.01) host:io(i*0.01,true) end
    assert(service.reads==1,"read storm consumed the server budget")
    assert(host:command("read",nil,1))
    host:io(1,true)
    local rival,mail=player(open(),73)
    local runner=start(host,inbox,"first")
    local second=start(rival,mail,"second")
    local now=2
    while runner.state.phase~="dead" and now<32 do
        now+=0.05
        runner:frame(now)
        second:frame(now)
        assert(host:command("input",runner:send(),now))
        assert(rival:command("input",second:send(),now))
        host:advance(8,now)
        rival:advance(8,now)
    end
    assert(runner.state.phase=="dead" and #host.host.writes==1)
    service.lostAck=true
    host:io(now,true)
    assert(host.profile.rev==0 and service.changes==1 and #host.host.writes==1)
    assert(host:command("input",runner:restart(now),now))
    host:advance(8,now)
    assert(host.host.attempt==2 and not host:wantsIO(now+0.99))
    service.lostAck=false
    host:io(now+1,true)
    assert(host.profile.rev==1 and host.profile.save.run.tries==1 and #host.host.writes==0)
    rival:io(now+1,true)
    assert(rival.broken and mail.tag=="lost" and service.changes==1)
    local fresh,reply=player(open(),73)
    assert(reply.tag=="profile" and fresh.profile.save.run.pending==504)
    assert(fresh:command("start","continue",1))
    fresh:start("return",100,1)
    local continued=Match.new(C.unpack(reply.value),1)
    assert(continued.state.checkpoint.seed==7 and continued.state.goTick==504)
    assert(continued.state.checkpoint.tries==1 and service.changes==1)
end
race()

local function maintenance()
    local open,service=setup()
    local db=open()
    local empty=Store.read(db,84)
    empty.save.coins=20
    assert(Store.commit(db,84,Store.transaction(empty,"old",empty.save))=="accepted")
    local user,mail=player(db,84)
    start(user,mail,"maintenance")
    local altered=Save.fresh()
    altered.coins=17
    service.data["fury-84"].data=C.pack(altered)
    table.insert(user.host.writes,Store.transaction(user.profile,"later",empty.save))
    user:io(3,true)
    assert(mail.tag=="lost" and user.stale and user.profile.save.coins==20)
    assert(Store.read(db,84).save.coins==17 and service.changes==1)
    assert(user:command("leave",nil,4))
    user:advance(8,4)
    assert(mail.tag=="blocked" and not user:command("start","fresh",4))
    service.data["fury-84"],service.info["fury-84"]=nil,nil
    assert(user:command("read",nil,5))
    user:io(5,true)
    assert(mail.tag=="blocked" and not user:command("start","fresh",5))
end
maintenance()

local function lateResponse()
    local open,service=setup()
    local db=open()
    local prior,mail=player(db,85)
    start(prior,mail,"uncertain")
    local earned=Save.fresh()
    earned.coins=83
    table.insert(prior.host.writes,Store.transaction(prior.profile,"first",earned))
    service.hangAck=true
    local stalled=coroutine.create(function() prior:io(3,true) end)
    assert(coroutine.resume(stalled) and prior.busy and service.changes==1)
    prior:close(4)
    prior:advance(8,19)
    assert(prior.done and prior.stale and prior.profile.rev==0)
    service.hangAck=false
    local joined=player(db,85)
    assert(joined.profile.save.coins==83 and joined.profile.rev==1)
    earned.coins+=10
    assert(Store.commit(db,85,Store.transaction(joined.profile,"second",earned))=="accepted")
    assert(coroutine.resume(stalled) and service.changes==2 and Store.read(db,85).save.coins==93)
    assert(prior.profile.rev==0 and not prior.busy)
    service.hangRead=true
    assert(joined:command("read",nil,2))
    local waiting=coroutine.create(function() joined:io(2,true) end)
    assert(coroutine.resume(waiting) and joined.busy)
    joined:close(3)
    assert(joined.done and not joined.busy)
    assert(coroutine.resume(waiting) and joined.profile.rev==1)
end
lateResponse()

local function failure()
    local open,service=setup()
    local db=open()
    local a,inbox=player(db,81)
    start(a,inbox,"waiting")
    local save=Save.fresh()
    for i=1,3 do
        save.coins=10*i
        table.insert(a.host.writes,Store.transaction({rev=i-1},"receipt-"..i,save))
    end
    service.budget[10]=0
    for _,t in ipairs({2,3,5}) do
        assert(a:wantsIO(t))
        a:io(t,true)
    end
    assert(not a:wantsIO(8.9) and a.profile.rev==0 and service.writes==0)
    service.budget[10]=3
    a:io(9,true)
    assert(a.profile.rev==3 and a.profile.save.coins==30 and service.changes==1)
    assert(#a.host.writes==0)
    save.coins=60
    table.insert(a.host.writes,Store.transaction(a.profile,"receipt-4",save))
    service.hangWrite=true
    local job=coroutine.create(function() a:io(10,true) end)
    assert(coroutine.resume(job) and a.busy)
    a:close(10)
    a:advance(8,24.9)
    assert(not a.done)
    a:advance(8,25)
    assert(a.done and a.stale and a.profile.rev==3 and not a:wantsIO(88))
    local count=inbox.count
    assert(coroutine.resume(job) and inbox.count==count and service.changes==1)
    assert(Store.read(db,81).save.coins==30 and a.profile.rev==3)

    local b,mail=player(db,82)
    start(b,mail,"outage")
    table.insert(b.host.writes,Store.transaction(b.profile,"stalled",save))
    service.budget[10]=0
    b:io(10,true)
    assert(b:command("leave",nil,10))
    b:advance(8,31)
    assert(mail.tag=="blocked" and not b:command("start","fresh",31))
    assert(b.profile.rev==0 and b:command("read",nil,32))
    b:io(32,true)
    assert(mail.tag=="profile" and b.profile.rev==0 and not b.stale)

    local c,notes=player(db,83)
    service.hangRead=true
    assert(c:command("read",nil,3))
    local read=coroutine.create(function() c:io(3,true) end)
    assert(coroutine.resume(read) and c.busy)
    c:advance(8,24)
    assert(notes.tag=="blocked" and not c:command("start","fresh",24))
    service.hangRead=false
    assert(c:command("read",nil,25))
    c:io(25,true)
    local seen=notes.count
    assert(notes.tag=="profile" and coroutine.resume(read))
    assert(notes.count==seen and not c.stale and not c.busy)
end
failure()
print("Private Studio profiles: consent, uncached loads, budgets, rejoin, receipts, outage and late responses")
