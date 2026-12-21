local revision=require("../work/revision")
local J=require("../work/cli/Fury/shared/js")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local Match=require("../work/cli/Fury/kiln/Match")
local C=require("../work/cli/Fury/bank/Codec")
local Server=require("../work/cli/Server/Replay")
local Store=require("../work/cli/Server/Store")
local identity=require("../work/cli/Fury/shared/Native").key

local function tour(level)
    local now=953
    local db=Store.memory()
    local save=Save.fresh()
    save.tutorialDone=true
    save.run=sim.create({seed=9},J.new(0)).checkpoint
    save.run.stop=level-1
    local ticket=Server.issue(9,"tour-"..level,"continue",save,999,now,0,"probe")
    local host=Server.new(ticket)
    local client=Match.new(C.unpack(C.pack(ticket)),now)
    assert(ticket.plan.seed==9 and client.state.stop==level-1)
    local function step(packet)
        assert(packet and host:accept(9,packet,now))
        host:drain(16)
        assert(not host.problem and client.seq==host.ack,host.problem)
        assert(host.tick==client.run.tick and host.state.phase==client.state.phase)
    end
    local ticks=0
    for attempt=1,5 do
        local hearts=if attempt<=2 then 2 elseif attempt<=4 or level==40 then 3 else 4
        local function opening(s)
            assert(s.pony.hearts==hearts and s.pony.maxHearts==hearts)
            assert(s.checkpoint.tries==attempt-1)
            if attempt>1 then assert(s.goTick==426 and s.phase=="intro") end
        end
        opening(host.state)
        opening(client.state)
        if attempt>1 then
            local disk=Store.read(db,9)
            local cold=Server.new(Server.issue(9,"reload-"..level,"continue",disk.save,101,now,disk.rev,"probe"))
            opening(cold.state)
            assert(cold.ticket.plan.seed==9)
            assert(identity(client.state.checkpoint)==identity(cold.state.checkpoint))
            assert(not client:restart(now),"retry debt bypass")
        end
        for _=1,400 do
            now+=0.05
            client:frame(now)
            step(client:send())
            if client.state.phase=="dead" then break end
        end
        assert(host.state.phase=="dead" and #host.writes==1)
        assert(host.save.run.tries==attempt and client.save.run.pending==426)
        assert(C.witness(host.save)==C.witness(client.save))
        local row=table.remove(host.writes,1)
        assert(row.version==20 and row.rev==attempt)
        assert(Store.commit(db,9,row)=="accepted")
        assert(Store.commit(db,9,row)=="duplicate")
        local disk=Store.read(db,9)
        assert(disk.rev==attempt and disk.save.run.tries==attempt and disk.save.run.pending==426)
        ticks+=host.tick
        if attempt<5 then
            step(client:restart(now))
            assert(host.attempt==attempt+1 and #host.writes==0)
        end
    end
    return ticks
end
assert(sim.rules==revision.rules)
local sum=0
for level=37,40 do sum+=tour(level) end
assert(sum==16515,sum)
print("R"..revision.rules.." L37–40 actual deaths, 16 Again + cold Continue pairs, 20 idempotent v20 settlements",sum)
