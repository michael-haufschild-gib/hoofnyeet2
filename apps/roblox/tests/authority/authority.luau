local A=require("../work/cli/Server/Authority")
local Store=require("../work/cli/Server/Store")
local Match=require("../work/cli/Fury/kiln/Match")
local C=require("../work/cli/Fury/bank/Codec")
local lib=require("../work/local/Library")
local db=Store.memory()
local key=421
local now=99
local replies={}
local function reply(tag,body)
    table.insert(replies,{tag,body})
end
local function session(id)
    local host=A.new(id,db,lib,reply)
    host:command("read",nil,now)
    host:io(now,true)
    assert(replies[#replies][1]=="profile")
    return host
end
local life=session(key)
assert(not life:command("start","continue",now))
assert(not life:command("start",{},now))
assert(not life:command("start","daily",now))
assert(life:command("start",{freeLevel=1},now))
assert(not life:command("start",{freeLevel=1},now))
life:start("private-uuid",101,now)
local replyTicket=replies[#replies]
assert(replyTicket[1]=="ticket")
local ticket=C.unpack(replyTicket[2])
assert(ticket.plan.free and ticket.plan.seed==101)
local run=Match.new(ticket,now)
now+=0.051
run:frame(now)
local first=run:send()
assert(life:command("input",first,now))
assert(life:command("input",first,now))
assert(life:advance(4)==4)
assert(life:advance(4)==2 and life.host.ack==1)
assert(replies[#replies][1]=="ack")
assert(life:command("leave",nil,now))
life:advance(7)
assert(replies[#replies][1]=="profile")
assert(not life.host and life.profile.rev==0)
local other=session(key)
local row=table.clone(other.profile.save)
row.coins=35
local function queue(host,revision,save,id)
    local item=Store.transaction({rev=revision},id,save)
    table.insert(host.host.writes,item)
end
assert(life:command("start","fresh",now))
life:start("case-2",12,now)
queue(life,0,row,"one")
local later=table.clone(row)
later.coins=42
queue(life,1,later,"two")
local write=db.update
local calls=0
function db:update(id,fn)
    calls+=1
    if calls==1 then error("quota") end
    return write(self,id,fn)
end
life:io(now,false)
assert(calls==0 and life.profile.rev==0)
life:io(now,true)
assert(calls==1 and life.profile.rev==0)
life:io(now,true)
assert(calls==1)
now+=2
life:io(now,true)
assert(calls==2 and life.profile.rev==2 and life.profile.save.coins==42)
assert(Store.read(db,key).save.coins==42)
assert(other:command("start","fresh",now))
other:start("race",11,now)
queue(other,0,row,"late")
other:io(now,true)
assert(other.profile.save.coins==42 and replies[#replies][1]=="lost")
local last=session(key)
assert(last:command("start","fresh",now))
last:start("closing",11,now)
queue(last,2,row,"closed")
last:close()
assert(not last.done)
last:advance(8)
last:io(now,true)
last:advance(8)
assert(last.done and Store.read(db,key).rev==3)
local failed=A.new(422,{read=function() error("offline") end},lib,reply)
failed:command("read",nil,now)
failed:io(now,true)
assert(replies[#replies][1]=="blocked" and not failed.profile)
assert(not failed:command("start","fresh",now))
print("Authoritative lifecycle, deduplicated batches, coalesced saves, retry, race, shutdown",calls)

local J=require("../work/cli/Fury/shared/js")
local N=require("../work/cli/Fury/shared/Native")
local clock=require("../work/cli/Fury/shared/game_clock")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local rows=require("../work/migrations")

local function migrated()
    for _,row in J.iter(rows.examples) do
        if row.raw.version==17 then
            local raw=C.unpack(C.pack(row.raw.data))
            assert(raw.run.stop==1 and raw.run.tries==1 and raw.run.tally.score==28120)
            raw.run.clock={runTicks=44,levelTicks=9,partial=false}
            local upgraded=C.upgrade(17,C.pack(raw))
            assert(upgraded.run.clock==nil,"v17 timing was never measured")
            return upgraded
        end
    end
    error("v17 required")
end

local function clockValidation()
    local save=migrated()
    for _,wrong in ipairs({
        {runTicks=4,levelTicks=5,partial=true},
        {runTicks=1.5,levelTicks=1,partial=true},
        {runTicks=2^52,levelTicks=0,partial=false},
        {runTicks=2,levelTicks=-1,partial=false},
        {runTicks=3,levelTicks=3,partial=0},
    }) do
        save.run.clock=wrong
        assert(C.upgrade(18,C.pack(save)).run.clock==nil)
    end
    for _,partial in ipairs({true,false}) do
        save.run.clock={runTicks=2^52-1,levelTicks=2,partial=partial}
        assert(N.key(C.upgrade(18,C.pack(save)).run.clock)==N.key(save.run.clock))
    end
    local opened=clock.openingClock(save.run)
    assert(opened.live~=save.run.clock and opened.live.partial==false)
    local fresh=clock.openingClock(J.null)
    assert(fresh.live.partial==false and fresh.live.runTicks==0)
    local state={checkpoint=migrated().run,watch=fresh}
    for _,phase in ipairs({"intro","wave","lull","boss","travel","demolition","pick","clear","dead"}) do
        state.phase=phase
        clock.tickFuryClock(state)
    end
    assert(fresh.live.runTicks==4 and fresh.live.levelTicks==4)
    state.demolition={ticks=91}
    clock.closeFuryClock(state)
    state.demolition.ticks=205
    local paid=clock.furyClock(state)
    assert(paid.runTicks==95 and paid.levelTicks==4 and not paid.partial)
    assert(clock.entryReceipt(state).clock==nil)
    paid.levelTicks=10
    assert(state.checkpoint.clock.levelTicks==4)
end

local function timedExit(mode,user,shutdown)
    local save=migrated()
    local initial=N.key(save)
    assert(Store.commit(db,user,Store.transaction({rev=0},"start",save))=="accepted")
    local service=session(user)
    assert(service:command("start",mode,now))
    service:start("clock-"..user,44,now)
    local client=Match.new(C.unpack(replies[#replies][2]),now)
    local host=service.host
    local partial=mode=="continue"
    assert(clock.furyClock(client.state).partial==partial)
    now+=0.201
    client:frame(now)
    local first=client.run.tick
    assert(first==24)
    assert(service:command("input",client:restart(now),now))
    service:advance(40)
    assert(client.state.step==0 and not client.state.goTick)
    assert(clock.furyClock(client.state).runTicks==first,"pause restart forfeited time")
    assert(N.key(host.state.watch)==N.key(client.state.watch),"server restart lost time")
    if partial then
        assert(#host.writes==1 and service:wantsIO(now),"live restart must save elapsed time")
        assert(client.save.run.clock.runTicks==first and N.key(host.save)==N.key(client.save))
        service:io(now,true)
        local parked=Store.read(db,user)
        assert(parked.rev==2 and parked.save.run.clock.levelTicks==first)
        assert(parked.save.run.tries==1 and N.key(parked.save.run.tally)==N.key(save.run.tally))
    else
        assert(#host.writes==0 and N.key(client.save)==initial)
    end
    now+=0.101
    client:frame(now)
    local elapsed=first+client.run.tick
    assert(elapsed==36)
    assert(service:command("input",client:send(),now))
    if shutdown then service:close() else assert(service:command("leave",nil,now)) end
    service:advance(1)
    assert(service.host and not service.done and #host.writes==0)
    service:advance(40)
    if partial then
        assert(#host.writes==1 and service:wantsIO(now))
        service:io(now,false)
        assert(Store.read(db,user).rev==2)
        service:io(now,true)
        service:advance(40)
        local durable=Store.read(db,user)
        assert(durable.rev==3 and not service.host)
        local paid=durable.save.run.clock
        assert(paid.partial and paid.levelTicks==elapsed and paid.runTicks==elapsed)
        assert(N.key(durable.save.run.tally)==N.key(save.run.tally))
        assert(service.done==true or not shutdown)
        local nextSession=session(user)
        assert(nextSession:command("start","continue",now))
        nextSession:start("return-"..user,45,now)
        assert(N.key(clock.furyClock(nextSession.host.state))==N.key(paid))
        nextSession:close()
        assert(nextSession.done and Store.read(db,user).rev==3)
    else
        assert(not service.host and Store.read(db,user).rev==1)
        assert(initial==N.key(Store.read(db,user).save),"unfinished run replaced a prior campaign")
    end
end

assert(Save.version==20)
clockValidation()
timedExit("continue",560,false)
timedExit("continue",561,true)
timedExit({freeLevel=1},562,false)
timedExit("fresh",563,false)
print("v18 clocks, active ticks, frozen holds, pause restart, durable leave and shutdown, Free Play and Fresh")

local sim=require("../work/cli/Fury/shared/game_def").furySim
local function perfectFarm()
    local state=sim.create(rows.first.options,J.new(0))
    local cursor=0
    local keys=rows.first.presses
    local extra=0
    local events=J.new(0)
    for tick=1,rows.first.tick do
        local input=J.new(0)
        while cursor<keys.length and keys[cursor][0]==tick do
            J.push(input,keys[cursor][1])
            cursor+=1
        end
        J.resize(events,0)
        sim.step(state,input,events)
        for _,event in J.iter(events) do
            if event.type~="spawn" then continue end
            for _,e in J.iter(state.enemies) do
                if e.uid==event.uid and e.parade then extra+=1 end
            end
        end
    end
    local progress=require("../work/cli/Fury/shared/games_fury_src_progress")
    local saved=progress.bankFuryRun(Save.fresh(),state,false).run
    assert(cursor==keys.length and state.phase=="travel" and saved.stop==1)
    assert(extra==22 and saved.tally.kills==38 and saved.tally.hits==20)
    assert(saved.tally.score==42030 and saved.tally.combo==20 and saved.tape==nil)
    assert(not saved.clock.partial and saved.clock.levelTicks==0 and saved.clock.runTicks==3290)
end

local function stopwatch(timeout)
    local demo=require("../work/cli/Fury/shared/game_demolition")
    local input=if timeout then J.new(0) else J.args("L","R")
    local state=sim.create({seed=11},J.new(0))
    local round=demo.demolitionAt(15)
    state.phase,state.demolition,state.stop="demolition",round,15
    state.checkpoint.stop=15
    state.watch.live.runTicks=173
    round.ticks=if timeout then demo.DEMOLITION_LIMIT-1 else 215
    round.damage=if timeout then 0 else demo.demolitionDamage(round)-1
    state.step=demo.DEMOLITION_GO-1+round.ticks
    state.time=state.step/sim.hz
    local events=J.new(0)
    local expected=173+round.ticks+1
    sim.step(state,input,events)
    assert(demo.demolitionResult(round)==(if timeout then "timeout" else "wrecked"))
    assert(state.checkpoint.clock.runTicks==expected and state.checkpoint.clock.levelTicks==0)
    local idle=J.new(0)
    for _=1,demo.DEMOLITION_DISPLAY do
        J.resize(events,0)
        sim.step(state,idle,events)
        assert(clock.furyClock(state).runTicks==expected)
    end
    assert(state.phase=="intro" and not state.demolition)
    sim.step(state,idle,events)
    local started=clock.furyClock(state)
    assert(started.runTicks==expected+1 and started.levelTicks==1 and not started.partial)
end
perfectFarm()
stopwatch(false)
stopwatch(true)
print("Farm arrival retained no spent kicks, timed final strike and expiry excluded 540 result ticks")

local function coldBonus(old)
    local Attempt=require("../work/cli/Fury/bank/Attempt")
    local selection=require("../work/cli/Fury/shared/games_fury_src_ui_selection")
    local demo=require("../work/cli/Fury/shared/game_demolition")
    local save=C.upgrade(18,C.pack(old))
    assert(not save.run.pending and save.run.clock.runTicks==52716)
    local function open()
        local plan=selection.planRun("continue",save,28)
        local ticket={rules=sim.rules,plan=plan}
        local state,events=Attempt.open(ticket,save)
        return {ticket=ticket,state=state,save=save},events
    end
    local legacy=open()
    assert(legacy.state.phase=="intro" and not legacy.state.demolition)
    save.run.pending="demolition"
    save=C.upgrade(19,C.pack(save))
    local run,out=open()
    local s=run.state
    assert(s.phase=="demolition" and s.demolition.target=="trabant")
    assert(out[0].type=="phase" and out[0].phase=="demolition")
    local idle=J.new(0)
    for _=1,demo.DEMOLITION_GO-1+60 do
        J.resize(out,0)
        sim.step(s,idle,out)
    end
    assert(Attempt.park(run) and not Attempt.park(run))
    save=C.upgrade(19,C.pack(run.save))
    assert(save.run.pending=="demolition" and save.run.clock.runTicks==52776)
    run,out=open()
    assert(run.state.demolition.ticks==0 and run.state.tally.score==5156800)
    local writes=0
    for _=1,demo.DEMOLITION_GO-1+demo.DEMOLITION_LIMIT do
        J.resize(out,0)
        sim.step(run.state,idle,out)
        for _,event in J.iter(out) do
            local _,changed=Attempt.settle(run,event)
            if changed then writes+=1 end
        end
    end
    save=C.upgrade(19,C.pack(run.save))
    assert(writes==1 and not save.run.pending and save.run.clock.levelTicks==0)
    assert(save.run.clock.runTicks==52776+demo.DEMOLITION_LIMIT and not Attempt.park(run))
    local paid=open()
    assert(paid.state.phase=="intro" and paid.state.stop==15)
    assert(paid.state.tally.score==5156800 and paid.state.perks.length==old.run.perks.length)
end
for _,row in J.iter(rows.examples) do
    if row.raw.version==18 then coldBonus(row.raw.data) end
end
print("v18 no retroactive bonus, v19 interrupted crossing reopens once and pays only active ticks")
