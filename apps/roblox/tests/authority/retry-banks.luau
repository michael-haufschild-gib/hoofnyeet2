local J=require("../work/cli/Fury/shared/js")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local charge=require("../work/cli/Fury/shared/game_combat_charge")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local title=require("../work/cli/Fury/shared/games_fury_src_ui_selection")
local tally=require("../work/cli/Fury/shared/Native")
local codec=require("../work/cli/Fury/bank/Codec")
local Attempt=require("../work/cli/Fury/bank/Attempt")
local rows=require("../work/migrations")

local none=J.new(0)
local mash=J.args("L","R","P","sDown",{key="P",held="S"},"sUp","cancel")

local function sample(version)
    for _,row in J.iter(rows.examples) do
        if row.raw.version==version then return codec.upgrade(version,codec.pack(row.raw.data)) end
    end
    error("missing trial v"..version)
end

local function reload(save)
    local disk=codec.upgrade(Save.version,codec.pack(save))
    assert(tally.key(disk)==tally.key(save),"loss changed on reload")
    return disk
end

local function ticket(save)
    return {rules=sim.rules,plan=title.planRun("continue",save,507)}
end

local function trial(bank,card)
    local s=Attempt.open(card,bank)
    return {ticket=card,state=s,save=bank}
end

local function freeOfDebt(s,checkpoint)
    local bank=s.tally
    assert(charge.specialCharge(s)==0 and not charge.specialReady(s),"SPECIAL after death")
    assert(s.meter.rage==0 and s.meter["until"]<=s.time,"RAGE after death")
    assert(not s.meter.special and not s.meter.guard and not s.meter.solo)
    assert(bank.score==checkpoint.tally.score and bank.hits==checkpoint.tally.hits)
    assert(bank.carriedKicks==nil and bank.forfeitedAt==bank.hits)
    assert(tally.key(bank.lastSpecial or {})==tally.key(checkpoint.tally.lastSpecial or {}))
    assert(s.stop==checkpoint.stop and s.meter.meter==(checkpoint.auto or s.mods.headStart))
    assert(tally.key(s.perks)==tally.key(checkpoint.perks))
end

local function die(run)
    local out=J.new(0)
    local s=run.state
    local before=run.save
    for _=1,sim.hz*70 do
        J.resize(out,0)
        sim.step(s,none,out)
        for _,event in J.iter(out) do
            if event.type=="phase" and event.phase=="dead" then
                local raced=reload(before)
                raced.run.rage=0.125
                local other={ticket=run.ticket,state=s,save=raced}
                local _,stale=Attempt.settle(other,event)
                assert(stale==false and other.save==raced,"lost a different tab's RAGE")
                local _,changed=Attempt.settle(run,event)
                assert(changed and run.save.runs==before.runs+1)
                assert(run.save.run.tries==before.run.tries+1)
                assert(run.save.run.tally.deaths==before.run.tally.deaths+1)
                local _,duplicate=Attempt.settle(run,event)
                assert(duplicate==false,"death settled twice")
                return
            end
        end
    end
    error("did not reach death")
end

local function retry(run)
    local old=run.ticket.plan.resume
    assert(Attempt.allowed(run.state)=="again")
    local s=Attempt.open(run.ticket,run.save,run.state)
    local disk=reload(run.save)
    local resumed=Attempt.open(ticket(disk),disk)
    freeOfDebt(resumed,old)
    assert(tally.key(s.checkpoint)==tally.key(resumed.checkpoint),"Again/Continue mismatch")
    assert(s.goTick==resumed.goTick and s.goTick>3*sim.hz)
    local out=J.new(0)
    while s.step<s.goTick do
        freeOfDebt(s,old)
        assert(Attempt.allowed(s)==nil)
        J.resize(out,0)
        sim.step(s,mash,out)
    end
    assert(s.phase=="wave" and s.inbox.length==0)
    freeOfDebt(s,old)
    return s
end

local function play(partial)
    local saved=sample(12)
    if partial then
        saved.run.tally.lastSpecial={uses=1,atHit=22}
    end
    local game=trial(reload(saved),ticket(saved))
    local count=if partial then 3 else 5
    assert(charge.specialCharge(game.state)==count)
    local paused=Attempt.open(game.ticket,saved,game.state)
    assert(charge.specialCharge(paused)==count and paused.meter.rage==saved.run.rage)
    assert(not paused.goTick and paused.meter.rage>0)
    die(game)
    local s=retry(game)
    if partial then
        game.state=s
        die(game)
        s=retry(game)
        assert(s.checkpoint.tries==2)
    end
    local out=J.new(0)
    local hits=s.tally.hits
    for i=1,9*sim.hz do
        local actions=if i%13==0 then J.args(if i%26==0 then "L" else "R") else none
        J.resize(out,0)
        sim.step(s,actions,out)
        if s.tally.hits>hits then
            assert(s.tally.hits==hits+1 and charge.specialCharge(s)==1)
            return
        end
    end
    error("no scoring kick")
end
play(false)
play(true)
print("Genuine death, partial and full migrated charge, pause, Again, repeated loss, reload, stale tab and first kick")

local host=require("../work/cli/Server/Replay")
local Match=require("../work/cli/Fury/kiln/Match")
local Store=require("../work/cli/Server/Store")

local function opening(fifth)
    assert(Save.version==20 and fifth.best==230270 and fifth.coins==260)
    assert(fifth.run.stop==4 and fifth.run.tries==0 and fifth.run.tally.hits==65)
    local now=77
    local start=host.issue(93,"private","continue",fifth,777,now,0,"r16")
    local client=Match.new(codec.unpack(codec.pack(start)),now)
    local server=host.new(start)
    assert(client.state.meter.rage==0.9643999999999993 and charge.specialCharge(client.state)==5)
    local function exchange(packet)
        assert(packet and server:accept(93,packet,now))
        server:drain(48)
        assert(not server.problem and server.ack==client.seq,server.problem)
        assert(tally.key(server.save)==tally.key(client.save),"local prediction diverged")
        assert(tally.key(server.state.checkpoint)==tally.key(client.state.checkpoint))
    end
    now+=0.12
    client:frame(now)
    local paid=client.run.tick
    exchange(client:restart(now))
    assert(not client.state.goTick and charge.specialCharge(client.state)==5)
    assert(client.state.meter.rage==fifth.run.rage and #server.writes==1)
    for _=1,700 do
        now+=0.1
        client:frame(now)
        exchange(client:send())
        if client.state.phase=="dead" then break end
    end
    assert(client.state.phase=="dead" and #server.writes==2)
    assert(client.save.run.clock.partial and client.save.run.clock.runTicks==paid+client.state.step)
    assert(client.state.checkpoint.rage==fifth.run.rage and not client.state.checkpoint.tally.forfeitedAt)
    assert(client.save.run.tally.forfeitedAt==65 and client.save.run.rage==nil)
    local storage=Store.memory()
    assert(Store.commit(storage,93,server.writes[1])=="accepted")
    local status,snapshot=Store.commit(storage,93,server.writes[2])
    assert(status=="accepted" and snapshot.rev==2 and snapshot.save.run.tally.forfeitedAt==65)
    assert(Store.commit(storage,93,server.writes[2])=="duplicate")
    exchange(client:restart(now))
    assert(client.state.goTick==426 and server.state.goTick==426)
    freeOfDebt(client.state,fifth.run)
    freeOfDebt(server.state,fifth.run)
    local saved=Store.read(storage,93)
    local resumed=Attempt.open(ticket(saved.save),saved.save)
    assert(resumed.goTick==426 and tally.key(resumed.checkpoint)==tally.key(client.state.checkpoint))
    assert(resumed.tally.hits==65 and resumed.tally.score==230270)
    assert(not client:restart(now))
    freeOfDebt(resumed,fifth.run)
end
opening(sample(13))
print("Level 5 v13 migration, restart, natural death, replay, restart receipt and v19 death receipt, Again and Continue")

local fresh=require("../work/cli/Fury/shared/game_fresh")
local T=require("../work/cli/Fury/shared/game_tuning")
local enlist=require("../work/cli/Fury/shared/game_combat_scripts").enlist
local strike=require("../work/cli/Fury/shared/game_combat_kick").resolveTap

local function entrant(s,side)
    enlist(s,{
        at=s.time+0.035,side=side,kind="grunt",actor="sheep",v=200,hp=1,flips=0,ammo=0,
        cloak=false,wait=false,size=1,path={type="march"},next=0,owner=0,crossed=false,count=0,
    })
end
local function press(s,side)
    s.step+=126
    s.time=s.step*T.STEP
    J.resize(s.events,0)
    entrant(s,side)
    strike(s,side)
end
local function earn(s,first,last,cost)
    s.phase="wave"
    for i=first,last do
        local side=if i%2==0 then 1 else -1
        if s.meter.armed then
            press(s,side)
            assert(not s.meter.armed and s.events[0].type=="spawn" and s.events[1].type=="super")
            assert(charge.specialCharge(s)==i-1,"AUTO counted as a hoof")
        end
        press(s,side)
        assert(s.tally.hits==65+i and charge.specialCharge(s)==i,"charge after real hit "..i)
        if i==cost then entrant(s,-side) end
        assert(charge.specialReady(s)==(i==cost))
    end
end
local function rebuild(level,pauseAt,cost)
    local saved=sample(13)
    local entry=saved.run
    entry.stop=level-1
    entry.tries=1
    entry.tally.deaths=1
    entry.tally.lastSpecial={uses=4,atHit=59}
    entry.tally.carriedKicks=6
    entry.auto={weapon="chipper",copy=false}
    local down=codec.upgrade(13,codec.pack(saved))
    local state=Attempt.open(ticket(down),down)
    assert(state.tally.forfeitedAt==65 and not state.tally.carriedKicks and not down.run.rage)
    assert(state.meter.armed and state.meter.weapon=="chipper")
    assert(charge.specialCharge(state)==0 and not state.goTick)
    earn(state,1,pauseAt,cost)
    down.run=fresh.checkpointOf(state,"next")
    local persisted=reload(down)
    local resumed=Attempt.open(ticket(persisted),persisted)
    assert(resumed.stop==level and resumed.tally.forfeitedAt==65 and charge.specialCharge(resumed)==pauseAt)
    assert(resumed.meter.rage==state.meter.rage)
    earn(resumed,pauseAt+1,cost,cost)
    local hit=65+cost
    assert(charge.redeemSpecial(resumed,hit))
    assert(not charge.redeemSpecial(resumed,hit))
    assert(resumed.tally.lastSpecial.uses==5 and resumed.tally.lastSpecial.atHit==hit)
    assert(not resumed.tally.forfeitedAt and charge.specialCharge(resumed)==0)
    assert(state.tally.forfeitedAt==65 and charge.specialCharge(state)==pauseAt)
end
rebuild(5,3,5)
rebuild(30,13,20)
rebuild(200,31,50)
print("Rebuilt each lost SPECIAL across a cold crossing and spent it once",5,20,50)

local function restAfterDeath()
    local first,other="LLRR.LL","LRRL.RR"
    local saved=sample(12)
    local opening=J.args({code=first,ticks=61},{code=other,ticks=1680})
    local played=J.args(first,other,first)
    saved.run.resting=opening
    saved.run.tally.recent=played
    local game=trial(reload(saved),ticket(saved))
    local before=game.state
    assert(tally.key(before.meter.resting)==tally.key(opening))
    before.meter.resting[0].ticks=16
    before.tally.recent=J.args(other)
    die(game)
    local state=retry(game)
    assert(tally.key(state.meter.resting)==tally.key(opening))
    assert(tally.key(state.tally.recent)==tally.key(played))
    sim.step(state,none,J.new(0))
    assert(state.meter.resting[0].ticks==60)
    assert(state.checkpoint.resting[0].ticks==61)
    assert(saved.run.resting[0].ticks==61)
end
restAfterDeath()
print("Entry cooldowns survived death, reload and countdown unchanged through the first combat tick")

local function holdFromFarm()
    local paid=sim.create({seed=11},none)
    local saved=Save.fresh()
    paid.tally.hits=5
    for _,pair in ipairs({{10,10},{20,15},{30,20},{40,25},{50,30},{100,40},{200,50}}) do
        local level,cost=pair[1],pair[2]
        paid.stop=level-2
        saved.run=fresh.checkpointOf(paid,"next")
        fresh.advanceFuryStop(paid)
        local disk=reload(saved)
        local state=Attempt.open(ticket(disk),disk)
        assert(state.stop==level-1 and state.tally.hits==5)
        assert(charge.specialCharge(state)==cost and charge.specialCharge(paid)==cost)
        assert(charge.nextSpecial(state)==charge.nextSpecial(paid))
    end
    assert(charge.redeemSpecial(paid,5))
    assert(not charge.redeemSpecial(paid,5) and charge.specialCharge(paid)==0)
    assert(paid.tally.lastSpecial.uses==1 and paid.tally.hits==5 and not paid.tally.carriedKicks)
end
holdFromFarm()

local function earnedAfterDeath()
    local s=sim.create({seed=11},none)
    s.stop=8
    s.tally.deaths,s.tally.forfeitedAt,s.tally.hits=1,8,13
    local saved=Save.fresh()
    saved.run=fresh.checkpointOf(s,"next")
    local disk=reload(saved)
    local run=trial(disk,ticket(disk))
    assert(run.state.stop==9 and charge.specialCharge(run.state)==10 and run.state.tally.hits==13)
    die(run)
    local nextTry=retry(run)
    assert(nextTry.tally.forfeitedAt==13 and nextTry.tally.hits==13)
end
earnedAfterDeath()
print("First five kicks bought one late SPECIAL. A newly charged bank after loss still cleared on the next death")

local function firstTravel()
    local tape=rows.missed
    local state=sim.create(tape.options,none)
    local events=J.new(0)
    local cursor=0
    for tick=1,tape.tick do
        local input=J.new(0)
        while cursor<tape.presses.length and tape.presses[cursor][0]==tick do
            J.push(input,tape.presses[cursor][1])
            cursor+=1
        end
        J.resize(events,0)
        sim.step(state,input,events)
    end
    assert(cursor==tape.presses.length and state.phase=="travel")
    assert(tape.presses[0][0]==530 and tape.presses[1][0]==930)
    assert(state.tally.hits==11 and state.tally.hurts==2)
    local progress=require("../work/cli/Fury/shared/games_fury_src_progress")
    local earned=reload(progress.bankFuryRun(Save.fresh(),state,false))
    assert(earned.run.stop==1 and earned.run.tally.combo==10 and earned.run.tally.score==25410)
    assert(tally.key(earned.run.tape)==tally.key(J.args(-1,1,1)))
    for _=1,2*sim.hz do
        if state.phase=="intro" then break end
        J.resize(events,0)
        sim.step(state,none,events)
    end
    assert(state.phase=="intro" and tally.key(state.checkpoint)==tally.key(earned.run))
    return earned,state
end

local function streaks()
    local saved,live=firstTravel()
    local run=trial(reload(saved),ticket(saved))
    local s=run.state
    assert(tally.key(live.checkpoint)==tally.key(s.checkpoint))
    for _,hero in ipairs({live,s}) do
        entrant(hero,1)
        local out=J.new(0)
        sim.step(hero,J.args("R"),out)
        local seen=0
        for _,e in J.iter(out) do
            if e.type=="trick" then
                assert(e.id=="jackhammer" and e.side==1)
                seen+=1
            end
        end
        assert(seen==1 and hero.tally.combo==11 and hero.tally.score==25750)
        assert(hero.tape.length==0 and hero.checkpoint.tape.length==3)
    end
    die(run)
    local again=retry(run)
    assert(not run.save.run.tape and not run.save.run.rage and run.save.run.tally.combo==0)
    assert(again.tape.length==0 and again.tally.bestCombo==10 and again.tally.combo==0)
    print("First Farm crossing, cold Jackhammer and loss without duplicate streak",s.checkpoint.tally.score)
end

streaks()
