local J=require("../work/cli/Fury/shared/js")
local Mirror=require("../work/cli/Fury/shared/packages_platform_src_chords").ControllerMirrors
local Practice=require("../work/cli/Fury/shared/games_fury_src_ui_moves_rehearsal")
local Match=require("../work/cli/Fury/kiln/Match")
local Controls=require("../work/cli/Fury/kiln/Controls")
local Server=require("../work/cli/Server/Replay")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE

for _,source in ipairs({"key","pad"}) do
    local second=if source=="key" then "pad" else "key"
    local pair=Mirror()
    assert(not pair.mirrored(source,"L",4000))
    assert(not pair.mirrored(second,"R",4000))
    assert(pair.mirrored(second,"L",4000))
    assert(not pair.mirrored(second,"L",4000),"one echo swallowed two kicks")
    pair.clear()
    assert(not pair.mirrored(source,"L",4000))
    assert(not pair.mirrored(second,"L",4000.001),"distinct stamps fell in the same sample")
    local hands=Practice.PracticeFingers()
    local first=hands.down(1,"L",4000,source)
    assert(first.key=="L" and first.tick==480)
    assert(J.nilish(hands.down(2,"L",4000,second)))
    assert(hands.down(3,"L",4000,second).tick==480)
    assert(hands.down(4,"L",4000).key=="L")
    hands.clear()
    assert(hands.down(5,"L",4000,source).key=="L")
end
local function kicks(raw,expected)
    local ticket=Server.issue(5,"chord",{freeLevel=20},Save.fresh(),11,2,0,"fixture")
    local client=Match.new(ticket,2)
    local authority=Server.new(ticket)
    local screen={screen="arena",draw={},match=client}
    for _,contact in ipairs(raw) do
        Controls.key(screen,contact[1],contact[3] or 2.001,contact[2])
    end
    for _,contact in ipairs(raw) do Controls.release(screen,contact[2] or contact[1],2.004,false) end
    client:frame(2.1)
    local message=client:send()
    local ordered={}
    for _,edge in ipairs(message[6]) do table.insert(ordered,edge[2]) end
    local log=table.concat(ordered,",")
    assert(log==expected,log)
    assert(authority:accept(5,message,2.1))
    authority:drain(20)
    assert(authority.ack==1 and not authority.problem)
end
local pad={"ButtonL1","Gamepad1:ButtonL1"}
local another={"ButtonL1","Gamepad2:ButtonL1"}
local key={"A"}
kicks({pad,key},"L")
kicks({key,pad},"L")
kicks({pad,another},"L,L")
kicks({pad,pad},"L")
kicks({key,{"Left"}},"L,L")
kicks({key,{"ButtonL1","Gamepad1:ButtonL1",2.00101}},"L,L")
kicks({key,pad,{"ButtonR1"}},"L,LR")
kicks({{"W"},{"ButtonA"}},"sDown,sUp")
kicks({{"W"},{"ButtonA"},{"S"}},"sDown,SP,sUp")
print("Controller echoes, same-device duplicates, independent stamped edges and held Lab/live chords")
