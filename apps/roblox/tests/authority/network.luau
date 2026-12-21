local J=require("../work/cli/Fury/shared/js")
local C=require("../work/cli/Fury/bank/Codec")
local Match=require("../work/cli/Fury/kiln/Match")
local Server=require("../work/cli/Server/Replay")
local Wire=require("../work/cli/Fury/bank/Wire")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local rows=require("../work/migrations")
local save=Save.fresh()
save.run=rows.dead.resume
save.tutorialDone=true
local start=Server.issue(77,"token-123","continue",save,417,2200,10,"r-j")
assert(start.plan.seed==11 and start.id=="token-123")
local host=Server.new(start)
local match=Match.new(C.unpack(C.pack(start)),2200,nil)
assert(match.state.stop==8 and match.state.checkpoint.tries==0)
match:down(1,"L",2200.005)
match:down(2,"R",2200.008)
match:up(1,2200.014,false)
match:up(2,2200.02,false)
match:frame(2200.09)
local first=match:send()
assert(first[5]==10 and #first[6]==2)
assert(first[6][2][2]=="R")
assert(not host:accept(76,first,2200.1))
assert(not host:accept(77,first,2200.0001))
for _,mutation in ipairs({
    function(m) m[9]=12 end,
    function(m) m[6]={{2,"X"},{1,"L"}} end,
    function(m) m[1]="wrong" end,
    function(m) m[6]={{3,"Q"}} end,
    function(m) m[6]={{3,"L",score=700}} end,
    function(m) m[6]={{3,"L",4}} end,
    function(m) m[6]={{3/0,"L"}} end,
    function(m) m[7]={{1,0/0}} end,
    function(m) m[5]=310000 end,
    function(m) m[6]=table.create(1000,{1,"L"}) end,
}) do
    local clone=table.clone(first)
    mutation(clone)
    assert(not host:accept(77,clone,2200.1))
end
assert(host:accept(77,first,2200.1))
assert(not host:accept(77,first,2200.1))
assert(host:drain(4)==4 and host.ack==0)
assert(host:drain(10)==6 and host.ack==1)
local function same()
    assert(host.tick==match.run.tick)
    assert(host.state.tally.score==match.state.tally.score)
    assert(host.state.phase==match.state.phase)
    assert(C.witness(host.save)==C.witness(match.save))
end
same()
local now=2200.09
for i=1,300 do
    now+=0.1
    match:frame(now)
    local msg=match:send()
    if msg and match.state.phase~="dead" then
        assert(host:accept(77,msg,now))
        host:drain(18)
        same()
    elseif match.state.phase=="dead" then
        if msg then assert(host:accept(77,msg,now)) end
        break
    end
end
assert(match.state.phase=="dead")
local retry=match:restart(now)
assert(retry and match.attempt==2 and match.run.tick==0 and match.state.checkpoint.tries==1)
assert(host:accept(77,retry,now))
assert(not match:restart(now))
assert(match.state.goTick>360)
local pre=match.state.goTick
for i=1,10 do
    now+=0.10
    match:down(i,"L",now-0.005)
    match:up(i,now,false)
    match:frame(now)
    assert(host:accept(77,match:send(),now))
end
while host.ack<match.seq do host:drain(17) assert(not host.problem,host.problem) end
assert(host.attempt==2 and host.state.goTick==pre and host.state.tally.deaths==1)
assert(host.state.tally.whiffs==match.state.tally.whiffs)
assert(host.save.runs==1 and host.save.run.tries==1)
assert(#host.writes==1)
same()
local fake=Server.new(start)
local unearned=table.clone(first)
unearned[6]={{1,"pick0"}}
assert(fake:accept(77,unearned,2200.1))
fake:drain(10)
assert(fake.problem and #fake.writes==0)
local wrong=Server.new(start)
local amended=table.clone(first)
amended[7]={{1,31415}}
assert(wrong:accept(77,amended,2200.1))
wrong:drain(10)
assert(wrong.problem and #wrong.writes==0)
print("Wire, bounded replay, ordered death settlement and immediate retry",host.tick,host.attempt,host.ack)

local function restartBonus(raw)
    local loaded=C.upgrade(18,C.pack(raw))
    loaded.run.pending="demolition"
    local time=3000
    local ticket=Server.issue(85,"prop-42","continue",loaded,491,time,0,"r-j")
    local client=Match.new(C.unpack(C.pack(ticket)),time)
    local verify=Server.new(ticket)
    local function exchange(packet)
        assert(packet and verify:accept(85,packet,time))
        verify:drain(24)
        assert(not verify.problem and client.seq==verify.ack)
        assert(C.witness(verify.save)==C.witness(client.save))
        assert(verify.state.phase==client.state.phase)
    end
    local function advance(frames)
        for _=1,frames do
            time+=0.125
            client:frame(time)
            exchange(client:send())
        end
    end
    assert(client.state.phase=="demolition" and client.state.demolition.ticks==0)
    client:down(1,"L",time+0.0005)
    client:up(1,time+0.015)
    advance(28)
    assert(client.state.step==420 and client.state.demolition.ticks==0 and client.state.demolition.damage==0)
    client:down(2,"L",time+0.05)
    client:up(2,time+0.06)
    advance(4)
    local spent=client.state.demolition.ticks
    assert(spent==55 and client.state.demolition.damage>0)
    client:pause()
    exchange(client:restart(time))
    assert(verify.attempt==2 and client.state.demolition.ticks==0)
    assert(client.state.demolition.damage==0 and verify.state.demolition.damage==0)
    assert(client.save.run.pending=="demolition" and client.save.run.clock.runTicks==52716+spent)
    advance(389)
    assert(client.state.phase=="demolition" and not client.save.run.pending)
    assert(#verify.writes==2 and client.save.run.clock.runTicks==52716+spent+5400)
    client:pause()
    exchange(client:restart(time))
    assert(verify.attempt==3 and client.state.phase=="intro" and not client.state.demolition)
    assert(client.state.tally.score==5156800 and verify.state.tally.score==5156800)
    assert(#verify.writes==2 and client.save.run.clock.levelTicks==0)
end
for _,row in J.iter(rows.examples) do
    if row.raw.version==18 then restartBonus(row.raw.data) end
end
print("Restart on an unpaid bonus reopens the prop. Restart after expiry opens level 16 with no duplicate payment")

local function shop()
    local Native=require("../work/cli/Fury/shared/Native")
    local Store=require("../work/cli/Server/Store")
    local sim=require("../work/cli/Fury/shared/game_def").furySim
    local tape=rows.first
    local profile=Save.fresh()
    profile.tutorialDone=true
    profile.run=sim.create({seed=tape.options.seed,perks=J.args("disco","honey")},J.new(0)).checkpoint
    local origin=992
    local ticket=Server.issue(91,"farm","continue",profile,0,origin,0,"r-j")
    local server=Server.new(ticket)
    local client=Match.new(C.unpack(C.pack(ticket)),origin)
    local cursor=0
    local function advance(to)
        while client.run.tick<to do
            local last=math.min(client.run.tick+13,to)
            while cursor<tape.presses.length-1 and tape.presses[cursor][0]<=last do
                local row=tape.presses[cursor]
                local at=origin+(row[0]-0.4)/sim.hz
                client:down(cursor,row[1],at)
                client:up(cursor,at+0.0005,false)
                cursor+=1
            end
            local time=origin+(last+0.2)/sim.hz
            client:frame(time)
            assert(client.run.tick==last)
            assert(server:accept(91,client:send(),time))
            server:drain(20)
            assert(not server.problem and server.ack==client.seq,server.problem)
        end
    end
    -- Give untimed selections their own input frame before crossing the next tick.
    local function choose(index)
        client:choose(index)
        client:frame(origin+(client.run.tick+0.5)/sim.hz)
        assert(client.awaiting)
    end
    advance(tape.tick-1)
    assert(client.state.phase=="pick" and cursor==20 and client.state.tally.coins==46)
    choose(nil)
    local purchase=tape.tick+784
    advance(purchase-1)
    assert(client.state.phase=="pick" and client.state.tally.coins==36)
    assert(math.round(server.state.meter["until"]*sim.hz)-server.tick==820)
    choose(0)
    advance(purchase)
    assert(client.state.phase=="travel" and #server.writes==1)
    assert(C.witness(client.save)==C.witness(server.save))
    local db=Store.memory()
    assert(Store.commit(db,91,server.writes[1])=="accepted")
    assert(Store.commit(db,91,server.writes[1])=="duplicate")
    local disk=Store.read(db,91)
    assert(disk.rev==1 and disk.save.run.rampage.ticks==604)
    local nextTicket=Server.issue(91,"return","continue",disk.save,0,origin,1,"r-j")
    local resumed=Match.new(nextTicket,origin)
    advance(purchase+215)
    local campaign=client.state.checkpoint
    assert(campaign.rampage.passenger=="panicWool" and campaign.rampage.stretch==4)
    assert(campaign.clock.runTicks==3290 and Native.key(resumed.state.checkpoint)==Native.key(campaign))
end
shop()
print("Live purchase and cold entry keep one 604-tick rush after 784 ticks shopping after paying for a fresh draw")
