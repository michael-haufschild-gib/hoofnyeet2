local J=require("../work/cli/Fury/shared/js")
local N=require("../work/cli/Fury/shared/Native")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local C=require("../work/cli/Fury/bank/Codec")
local Store=require("../work/cli/Server/Store")
local rows=require("../work/migrations")
assert(Save.version==rows.version)
for _,sample in J.iter(rows.examples) do
    local upgraded=C.upgrade(sample.raw.version,C.pack(sample.raw.data))
    assert(N.key(upgraded)==N.key(sample.expected),"migration v"..sample.raw.version)
    if sample.raw.version==12 then
        assert(upgraded.coins==114 and upgraded.best==52610 and upgraded.run.stop==2)
    end
end
assert(not pcall(C.upgrade,Save.version+1,C.pack(Save.fresh())))
assert(not pcall(C.unpack,{"o","v",false,"v",42}))
assert(not pcall(C.unpack,{"a","bad",Extra=42}))
local weird={a=J.args(false,J.null,0,0.003,268435456.0125),b=J.new(0),c={},d=0}
assert(N.key(weird)==N.key(C.unpack(C.pack(weird))))
local backend={}
local data={}
function backend:read(key) return data[key] end
local failed=false
function backend:update(key,change)
    if failed then error("quota exhausted") end
    local result=change(data[key])
    if result then data[key]=result end
    return result
end
local a=Store.read(backend,3)
local b=Store.read(backend,3)
assert(a.rev==0 and b.rev==0)
a.save.coins=9
local first=Store.transaction(a,'try1.1',a.save)
local outcome,ack=Store.commit(backend,3,first)
assert(outcome=="accepted" and ack.rev==1)
local repeated,reissued=Store.commit(backend,3,first)
assert(repeated=="duplicate" and reissued.save.coins==9)
b.save.coins=44
local stale,current=Store.commit(backend,3,Store.transaction(b,"other.1",b.save))
assert(stale=="conflict" and current.rev==1 and current.save.coins==9)
local save=table.clone(ack.save)
save.coins=19
local change=Store.transaction(ack,"try2.1",save)
failed=true
assert(Store.commit(backend,3,change)=="retry" and Store.read(backend,3).save.coins==9)
failed=false
assert(Store.commit(backend,3,change)=="accepted" and Store.read(backend,3).save.coins==19)
assert(Store.read(backend,4).rev==0)
local record=next(data)
data[record].version+=1
assert(not pcall(Store.read,backend,3))
assert(Store.commit(backend,3,change)=="blocked")
print("Native envelope and save",rows.examples.length,"JS migrations, duplicate sessions and quota retry passed")

local first,second="LLRR.LL","LRRL.RR"
local function oldEntry()
    for _,sample in J.iter(rows.examples) do
        if sample.raw.version==14 then return C.unpack(C.pack(sample.raw.data)) end
    end
    error("missing v14 save")
end

local function account()
    local old=oldEntry()
    local run=old.run
    assert(run.stop==46 and run.tally.forfeitedAt==998)
    run.resting=J.args({code=first,ticks=61},{code=second,ticks=1680})
    run.tally.recent=J.args(first,second,first)
    local before=C.upgrade(14,C.pack(old)).run
    assert(not before.resting and not before.tally.recent and before.tally.forfeitedAt==998)
    local function round()
        local migrated=C.upgrade(Save.version,C.pack(old)).run
        assert(migrated.stop==46 and migrated.tally.forfeitedAt==998)
        return migrated
    end
    assert(N.key(round())==N.key(run))
    for _,bad in J.iter(J.args(0,9,61,61.25,1681,"900")) do
        run.resting[1].ticks=bad
        assert(not round().resting)
    end
    run.resting[1]={code=first,ticks=62}
    assert(not round().resting)
    run.resting=nil
    local recent=J.args(second)
    for _=1,48 do J.push(recent,first) end
    J.push(recent,second,"toString","__proto__",J.null,J.args(first))
    run.tally.recent=recent
    local cleaned=round().tally.recent
    assert(cleaned.length==49 and cleaned[48]==second)
    for i=0,47 do assert(cleaned[i]==first) end
end
account()
print("Native v14 migration, v15 history order, cooldown bounds and duplicates")

local function receipts()
    local versions={}
    for _,row in J.iter(rows.examples) do
        local v=row.raw.version
        assert(v>=1 and v<Save.version and not versions[v],"unrecognized migration v"..v)
        versions[v]=row.raw.data
    end
    for v=1,Save.version-1 do assert(versions[v],"missing migration v"..v) end
    assert(Save.version==20 and versions[19].run and versions[15].run and versions[16].run and versions[17].run and versions[18].run)
    local actual=versions[15]
    local run=C.upgrade(15,C.pack(actual)).run
    assert(run.seed==actual.run.seed and run.stop==actual.run.stop and run.tries==actual.run.tries)
    assert(run.tally.hits==actual.run.tally.hits and run.tally.score==actual.run.tally.score)
    local charge=require("../work/cli/Fury/shared/game_combat_charge")
    local sim=require("../work/cli/Fury/shared/game_def").furySim
    local s=sim.create({seed=run.seed,resume=run},J.new(0))
    assert(s.stop==49 and s.tally.hits==1869 and s.tally.lastSpecial.atHit==1841)
    assert(s.tally.lastSpecial.uses==89 and charge.specialCharge(s)==30)
    assert(charge.nextSpecial(s)=="runaway" and charge.redeemSpecial(s,1869))
    assert(charge.specialCharge(s)==0 and not charge.redeemSpecial(s,1869))
    return actual
end

local function migrationCrossings(old)
    local sim=require("../work/cli/Fury/shared/game_def").furySim
    local charge=require("../work/cli/Fury/shared/game_combat_charge")
    local costs={{1,5},{10,10},{20,15},{30,20},{40,25},{50,30},{100,40},{200,50}}
    for _,row in ipairs(costs) do
        local stop,cost=row[1]-1,row[2]
        for _,earned in ipairs({0,1,4,19,20,21,78}) do
            local save=C.unpack(C.pack(old))
            local entry=save.run
            entry.stop=stop
            entry.tries=0
            local t=entry.tally
            t.hits=40+earned
            t.lastSpecial={uses=2,atHit=40}
            t.forfeitedAt,t.carriedKicks=nil,nil
            local result=C.upgrade(15,C.pack(save))
            local proof=C.upgrade(Save.version,C.pack(result))
            local paid=proof.run.tally
            assert(paid.hits==t.hits and paid.lastSpecial.atHit==40 and paid.lastSpecial.uses==2)
            assert(N.key(proof)==N.key(result),"migration changed on reload")
            local due=if earned>=20 then cost else math.min(earned,cost)
            local s=sim.create({seed=proof.run.seed,resume=proof.run},J.new(0))
            assert(charge.specialCharge(s)==due,"v15 price L"..(stop+1).." from "..earned)
        end
    end
end
migrationCrossings(receipts())
print("All prior envelopes, full and partial legacy banks, unchanged paid hits after cold reload")

local function oldReceipts(old)
    local sim=require("../work/cli/Fury/shared/game_def").furySim
    local checkpoint=require("../work/cli/Fury/shared/game_fresh").checkpointOf
    local charge=require("../work/cli/Fury/shared/game_combat_charge")
    local function state(save)
        local run=C.upgrade(Save.version,C.pack(save)).run
        return sim.create({seed=run.seed,resume=run},J.new(0))
    end
    local function pay(raw,due,cost)
        local upgraded=C.upgrade(9,C.pack(raw))
        local s=state(upgraded)
        local hits=s.tally.hits
        assert(hits==raw.run.tally.hits and charge.specialCharge(s)==due,
            "v9 L"..(s.stop+1).." charge "..charge.specialCharge(s).." expected "..due)
        local paid=hits+cost-due
        assert(paid-s.tally.lastSpecial.atHit>=5)
        s.tally.hits=paid
        assert(charge.specialCharge(s)==cost and charge.redeemSpecial(s,paid))
        upgraded.run=checkpoint(s)
        local again=state(upgraded)
        local receipt=again.tally.lastSpecial
        assert(receipt and receipt.atHit==paid and receipt.uses==3)
        assert(charge.nextSpecial(again)==charge.nextSpecial(s))
        assert(charge.specialCharge(again)==0 and not charge.redeemSpecial(again,paid))
    end
    assert(old.run.stop==1 and old.run.tally.hits==12 and old.run.tally.lastSpecial.atHit==11)
    pay(old,1,5)
    local prices={{1,5},{10,10},{20,15},{30,20},{40,25},{50,30},{100,40},{200,50}}
    for _,row in ipairs(prices) do
        local cost=row[2]
        for kicks=0,5 do
            local raw=C.unpack(C.pack(old))
            raw.run.stop=row[1]-1
            raw.run.tally.lastSpecial={atHit=10,uses=2}
            raw.run.tally.hits=10+kicks
            local due=if kicks==5 then cost else math.min(4*kicks,kicks+cost-5)
            pay(raw,due,cost)
        end
    end
    print("Farm tooth and 48 old balances kept every real hit and a reloadable third receipt")
end
for _,row in J.iter(rows.examples) do
    if row.raw.version==9 then oldReceipts(row.raw.data) end
end

local function v16Limits(old)
    local function read(save,version)
        return C.upgrade(version or Save.version,C.pack(save)).run
    end
    local prior=read(old,16)
    assert(prior.stop==1 and prior.seed==11 and prior.auto==old.run.auto)
    assert(prior.tally.combo==0 and prior.tally.bestCombo==12)
    assert(prior.rage==old.run.rage and prior.tally.hits==12 and prior.tally.score==28120)
    local sheet=C.unpack(C.pack(old))
    local entry=sheet.run
    entry.rage=nil
    entry.tally.combo=12
    entry.tape=J.args(-1,1,1)
    entry.rampage={ticks=329,stretch=0,passenger="sheep"}
    local stripped=read(sheet,16)
    assert(stripped.tally.combo==0 and not stripped.tape and not stripped.rampage)
    assert(N.key(read(sheet))==N.key(entry))
    for v=17,19 do
        local trial=C.unpack(C.pack(sheet))
        for _,ticks in ipairs({0,100,329,330,449,450}) do
            trial.run.rampage.ticks=ticks
            local bank=read(trial,v).rampage
            if ticks==0 or ticks>449 then assert(not bank)
            else assert(bank.ticks==math.min(ticks,329) and bank.passenger=="sheep") end
        end
        trial.run.perks=J.args("honey","disco")
        trial.run.rampage={ticks=1469,stretch=4}
        assert(read(trial,v).rampage.ticks==1289)
        assert(not read(trial,20).rampage)
    end
    local invalid=0
    local function reject(record)
        assert(not read(record).rampage)
        invalid+=1
    end
    for _,name in J.iter(J.args("__proto__","constructor","sun","piggy","absent",J.null)) do
        local trial=C.unpack(C.pack(sheet))
        trial.run.rampage.passenger=name
        reject(trial)
    end
    for _,ticks in J.iter(J.args(-1,0,0.5,330,9000,"200",J.null)) do
        local trial=C.unpack(C.pack(sheet))
        trial.run.rampage.ticks=ticks
        reject(trial)
    end
    local paid=C.unpack(C.pack(sheet))
    paid.run.perks=J.args("honey","disco")
    paid.run.rampage={ticks=1289,stretch=4}
    assert(read(paid).rampage.ticks==1289)
    for _,count in ipairs({-1,1,3,4.5,5}) do
        paid.run.rampage.stretch=count
        reject(paid)
    end
    paid.run.rampage={ticks=1290,stretch=4}
    reject(paid)
    for _,tries in ipairs({1,0.5}) do
        local trial=C.unpack(C.pack(sheet))
        trial.run.tries=tries
        local clean=read(trial)
        assert(not clean.tape and clean.tally.combo==0)
        reject(trial)
    end
    local spend=C.unpack(C.pack(sheet))
    spend.run.rage=0.25
    reject(spend)
    for _,tape in ipairs({J.new(0),J.args(1,0),J.args("1",-1),1,{},J.args(1,-1,1,-1,1,-1,1,-1,1)}) do
        local trial=C.unpack(C.pack(sheet))
        trial.run.tape=tape
        assert(not read(trial).tape)
        invalid+=1
    end
    assert(invalid==28)
    print("Level 2 old meter, live passenger and rejected arrivals",invalid)
end
for _,row in J.iter(rows.examples) do
    if row.raw.version==16 then v16Limits(row.raw.data) end
end


local function rider(old)
    local sim=require("../work/cli/Fury/shared/game_def").furySim
    local T=require("../work/cli/Fury/shared/game_tuning")
    local progress=require("../work/cli/Fury/shared/games_fury_src_progress")
    local save=C.upgrade(16,C.pack(old))
    save.run.rage=nil
    save.run.rampage={ticks=329,stretch=0,passenger="sheep"}
    local before=C.upgrade(Save.version,C.pack(save))
    local s=sim.create({seed=11,resume=before.run},J.new(0))
    assert(s.meter["until"]==329*T.STEP and s.meter.passenger=="sheep")
    local marks=0
    local events,none=J.new(0),J.new(0)
    for step=1,329 do
        J.resize(events,0)
        sim.step(s,none,events)
        for _,event in J.iter(events) do
            if event.type=="rampage" then
                marks+=1
                assert(not event.on and step==329)
            end
        end
    end
    assert(marks==1 and s.meter["until"]==0)
    assert(s.checkpoint.rampage.ticks==329 and before.run.rampage.ticks==329)
    for _=1,70*sim.hz do
        if s.phase=="dead" then break end
        J.resize(events,0)
        sim.step(s,none,events)
    end
    assert(s.phase=="dead")
    local settled=progress.bankFuryRun(before,s,true)
    assert(settled.run.tries==1 and not settled.run.rampage)
    local disk=C.upgrade(Save.version,C.pack(settled))
    local cold=sim.create({seed=11,resume=disk.run},none)
    local again=sim.create({seed=11,resume=s.checkpoint,retry="death"},none)
    assert(cold.goTick==504 and again.goTick==504)
    assert(N.key(cold.checkpoint)==N.key(again.checkpoint))
    assert(not again.meter.passenger and not again.checkpoint.rampage)
    print("Cold rider, one expiration and no second ride on Again",marks)
end
for _,row in J.iter(rows.examples) do
    if row.raw.version==16 then rider(row.raw.data) end
end

local function unpaidRetry(old)
    local sim=require("../work/cli/Fury/shared/game_def").furySim
    local progress=require("../work/cli/Fury/shared/games_fury_src_progress")
    local retry=require("../work/cli/Fury/shared/game_retry")
    local clock=require("../work/cli/Fury/shared/game_clock")
    local saved=C.upgrade(17,C.pack(old))
    saved.run.clock={runTicks=3149,levelTicks=800,partial=false}
    for _,bad in ipairs({-1,0,1.5,505,true,"360","demolition",{}}) do
        saved.run.pending=bad
        local loaded=C.upgrade(19,C.pack(saved)).run
        assert(not loaded.pending and loaded.clock.levelTicks==800)
    end
    saved.run.pending=504
    local buttons=J.args("L","R","sDown","sUp")
    local out=J.new(0)
    local function play(n,display)
        saved=C.upgrade(19,C.pack(saved))
        local state=sim.create({seed=saved.run.seed,resume=saved.run},out)
        assert(state.goTick==saved.run.pending and retry.retryNumber(state)==display)
        for _=1,n do
            J.resize(out,0)
            sim.step(state,buttons,out)
        end
        saved=progress.bankFuryTime(saved,state)
        assert(state.inbox.length==0 and state.tally.whiffs==saved.run.tally.whiffs)
        return state
    end
    assert(play(264,J.null).phase=="intro" and saved.run.pending==240)
    assert(play(239,2).phase=="intro" and saved.run.pending==1)
    local live=play(1,1)
    assert(live.phase=="wave" and retry.retryNumber(live)==0)
    assert(not saved.run.pending and clock.furyClock(live).runTicks==3653)
end
for _,row in J.iter(rows.examples) do
    if row.raw.version==17 then unpaidRetry(row.raw.data) end
end
print("v19 cold Again pays only the remaining 240 and 1 ticks and rejects invalid debts")
