local App=require("../work/cli/Fury/kiln/App")
local Pony=require("../work/local/Pony")
local poses=require("../work/local/Resources")
local save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE.fresh()
local Codec=require("../work/cli/Fury/bank/Codec")
local app=App.new({},Pony,poses,{actors=32,loot=20,popups=28,effects=32},{})
app:receive("profile",Codec.pack(save),0)
app:command("free",0.02)
app:paint(0.03,720,450,"gamepad")
local now=0.03
for _,pair in ipairs({
    {"DPadLeft",1},{"DPadDown",1},{"ButtonL1",1},{"DPadRight",2},{"DPadUp",12},
    {"ButtonR1",62},{"ButtonR1",112},{"ButtonR1",162},{"ButtonR1",200},
    {"DPadRight",200},{"DPadLeft",199},{"DPadDown",189},{"ButtonL1",139},
}) do
    now+=0.03
    app:key(pair[1],now)
    app:release(pair[1],now+0.001)
    app:paint(now+0.002,720,450,"gamepad")
    assert(app.level==pair[2],"dial "..pair[1].." expected "..pair[2].." actual "..app.level)
    assert(app.draw.zones[app.draw.selected].key=="play","controller launch target lost")
end
app:key("ButtonA",now+0.05)
if app.screen=="guide" then app:command("go",now+0.06) end
assert(app.screen=="starting")
local sent
app:drain(now+0.1,function(tag,data)
    assert(tag=="start" and data.freeLevel==139 and not sent)
    sent=true
end)
assert(sent)
print("Free Play controller clamps ±1, ±10 and ±50 before one level 139 launch")
