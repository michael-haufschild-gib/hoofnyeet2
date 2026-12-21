local App=require("../work/cli/Fury/kiln/App")
local J=require("../work/cli/Fury/shared/js")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local Replay=require("../work/cli/Server/Replay")
local Codec=require("../work/cli/Fury/bank/Codec")
local Practice=require("../work/cli/Fury/shared/games_fury_src_ui_moves_rehearsal")
local lib=require("../work/local/Library")
local booking=require("../work/cli/Fury/kiln/Gallery").new(lib,nil)
local Pony=require("../work/local/Pony")
local clips=require("../work/local/Resources")
local nextTime=100.0
local shows=require("../work/Showbook")
shows.clips=require("../work/performances")
local app=App.new(lib,Pony,clips,{actors=32,loot=20,popups=28,effects=32,show=shows.peak},shows)
local w,h=360,688
local function render(seconds)
    nextTime+=seconds or 0.016
    local d=app:paint(nextTime,w,h)
    assert(d.over==0 and d.buttons<=#d.zones)
    booking:plan(app)
    for k=1,d.n.art do
        local key=d.data.art[k].value
        local index=assert(lib.index[key],key)
        assert(booking.wanted[index[1]]~=nil,app.screen.." "..key)
    end
    for k=1,d.n.text do
        local c=d.data.text[k]
        assert(type(c.value)=="string" and J.finite(c.x) and J.finite(c.y),c.value)
    end
    for index=1,d.buttons do
        local z=d.zones[index]
        assert(z.x>=-0.1 and z.y>=-0.1 and z.r<=w+0.1 and z.b<=h+0.1,z.key)
        local hit=d:hit((z.x+z.r)/2,(z.y+z.b)/2)
        assert(hit==z.key,z.key.."/"..tostring(hit))
    end
    return d
end
local function tap(key)
    local d=render()
    local z=d:find(key)
    assert(z,app.screen.."/"..key)
    app:contact("finger","Touch",(z.x+z.r)/2,(z.y+z.b)/2,nextTime)
    app:release("finger",nextTime)
end
render()
local profile=Save.fresh()
app:receive("profile",Codec.pack(profile),nextTime)
assert(app.screen=="title")
assert(not render():find("practice"))
local late=Save.fresh()
late.run={seed=11,stop=196,perks=J.new(0)}
app:receive("profile",Codec.pack(late),nextTime)
for _,size in ipairs({{320,568},{390,844},{768,1024},{844,390},{1440,900}}) do
    w,h=size[1],size[2]
    for _,key in ipairs({"controls","gear","records","practice"}) do
        tap(key)
        if key~="controls" then
            tap("next")
            tap("prev")
        end
        tap("back")
        assert(app.screen=="title")
    end
end
w,h=390,844
tap("practice")
tap("watch")
assert(app.studio.round.mode=="watch")
tap("reset")
local count=0
for ordinal=1,50 do
    local room=app.studio
    local figure=room.figure
    shows.ready=figure.code
    local panel=render(0)
    local goal=Practice.moveTargets(figure)
    local listed=false
    for i=1,panel.n.text do
        if panel.data.text[i].value==goal.label then listed=true end
    end
    assert(listed,"missing reach for "..figure.code)
    local boxes=Practice.moveStrip(figure)
    local start=nextTime+0.1
    for i,box in J.iter(boxes) do
        local at=start+i*0.15
        for j,pad in J.iter(Practice.MOVE_CALLS[box.key].pads) do room:down(j,pad,at) end
        for j in J.iter(Practice.MOVE_CALLS[box.key].pads) do room:up(j) end
        nextTime=at
        render(0.001)
    end
    render(0.11)
    assert(room.round.call.kind=="complete" and room.round.mode=="play",figure.code)
    assert(app.draw:find("skip") and not app.draw:find("L"))
    tap("skip")
    tap("watch")
    render(0.04)
    app:key("ButtonB",nextTime)
    assert(not room.playback)
    count+=1
    tap("next")
end
assert(app.studio.index==0 and app.save.runs==0)
tap("back")
app:receive("profile",Codec.pack(profile),nextTime)
tap("new")
tap("fresh")
if app.screen=="guide" then tap("go") end
local sent={}
local function emit(tag,body) table.insert(sent,{tag,body}) end
app:drain(nextTime,emit)
assert(sent[1][1]=="start" and sent[1][2]=="fresh")
local ticket=Replay.issue(12,"case","fresh",profile,23,nextTime,0,lib.release)
app:receive("ticket",Codec.pack(ticket),nextTime)
assert(app.screen=="loading" and not app.match)
app:ready(nextTime)
render(0.08)
assert(app.match.state.phase=="intro" and app.screen=="arena")
local controls=require("../work/cli/Fury/shared/games_fury_src_controls").furyControls
local function measure(width,height,device,power)
    local view={width=width,height=height,safe={left=0,right=0,top=0,bottom=0}}
    local expected=controls(view,device,power).pads
    local draw=app:paint(nextTime,width,height,device)
    for _,key in ipairs({"L","R","P","S"}) do
        local box=expected[key]
        if key=="P" and not power then
            assert(box.w==0 and box.h==0 and not draw:find("P"))
            continue
        end
        local zone=assert(draw:find(key))
        local center=box.x+box.w/2
        assert(zone.x==center-box.w/2 and zone.r==center+box.w/2,key)
        if power then assert(zone.x==box.x and zone.r==box.x+box.w,key) end
        assert(zone.y==box.y and zone.b==box.y+box.h,key)
        assert(draw:hit(zone.x+1,zone.y+1)==key)
        assert(draw:hit(zone.r-1,zone.b-1)==key)
    end
    return expected.L
end
for _,size in ipairs({{390,844},{1440,900},{320,568},{568,320}}) do
    for _,power in ipairs({false,true,false}) do
        app.match.state.stop=if power then 19 else 0
        local mobile=measure(size[1],size[2],"mobile",power)
        local desktop=measure(size[1],size[2],"desktop",power)
        assert(desktop.w==math.round(mobile.w*0.9) and desktop.h==math.round(mobile.h*0.9))
        measure(size[1],size[2],"mobile",power)
    end
end
render(0)
app:key("A",nextTime)
app:key("D",nextTime+0.005)
app:release("A",nextTime+0.01)
app:release("D",nextTime+0.012)
render(0.1)
app:drain(nextTime,emit)
local packet=sent[#sent][2]
assert(packet[6][2][2]=="R",packet[6][2][2])
tap("pause")
local held=app.match.run.tick
render(2)
assert(app.match.run.tick==held)
local function exerciseCover()
    local s=app.match.state
    local stop,phase,oldW,oldH=s.stop,s.phase,w,h
    local recent,resting=s.tally.recent,s.meter.resting
    local function card(index,expected)
        local panel=render(0)
        assert(app.studio.index==index,"wrong starter "..app.studio.index)
        local text=nil
        for i=1,panel.n.text do
            local t=panel.data.text[i]
            if string.find(t.value,"cover") or string.find(t.value,"in battle") then
                assert(not text and t.x-t.w/2>=0 and t.x+t.w/2<=w,"bad card bounds")
                text=t.value
            end
        end
        assert(text==expected,"slot "..index.." got "..tostring(text).." expected "..tostring(expected))
    end
    local function open(expected)
        app:command("resume",nextTime)
        app:command("pause",nextTime)
        local panel=render(0)
        assert(app.screen=="pause")
        local line=nil
        for i=1,panel.n.text do
            local t=panel.data.text[i]
            if string.find(t.value,"cover") and t.z>108 then
                assert(panel:hit(t.x,t.y)=="practice","no route to this move")
                line=t.value
            end
        end
        assert(line==expected,"pause said "..tostring(line).." expected "..tostring(expected))
        tap("practice")
    end
    s.tally.recent=J.args("LLRR.LL","LRXRR.RX")
    s.meter.resting=J.args({code="LLRR.RR",ticks=601})
    s.phase,s.stop="wave",39
    open(nil)
    card(0,nil)
    tap("back")
    s.stop=40
    open("Fresh · +1s cover")
    card(0,"Fresh · +1s cover")
    tap("back")
    s.stop=103
    open("Fresh · +1.4s cover")
    for _,size in ipairs({{320,568},{568,320},{1440,900}}) do
        w,h=size[1],size[2]
        card(2,"Fresh · +1.4s cover")
        tap("prev")
        card(1,"Rest 6s in battle")
        tap("prev")
        card(0,"Ready · usual cover")
        tap("next")
        tap("next")
    end
    tap("back")
    assert(s.tally.recent.length==2 and s.meter.resting[0].ticks==601 and app.match.run.tick==held)
    s.phase="travel"
    open("Fresh · +1.4s cover")
    card(2,"Fresh · +1.4s cover")
    tap("back")
    for _,hidden in ipairs({"demolition"}) do
        s.phase=hidden
        open(nil)
        card(0,nil)
        tap("back")
    end
    s.stop,s.phase,w,h=stop,phase,oldW,oldH
    s.tally.recent,s.meter.resting=recent,resting
end
exerciseCover()
local function clearTip(d)
    local last=0
    for i=1,d.n.text do
        local t=d.data.text[i]
        if t.value=="PAUSED" or t.z==108 then
            assert(t.y-t.h/2>=last+0.99,"overlapping pause tip at "..d.w.." x "..d.h)
            last=t.y+t.h/2
        end
    end
    local face=false
    for i=1,d.n.art do
        local part=d.data.art[i]
        local angle=math.rad(part.turn)
        local up=math.abs(part.w*math.sin(angle))+math.abs(part.h*math.cos(angle))
        assert(part.y-up/2>last,"covered smirk at "..d.w.." x "..d.h)
        if string.find(part.value,"faces/") then face=true end
    end
    assert(face)
end
local function fanTip()
    local s=app.match.state
    local recent,resting=s.tally.recent,s.meter.resting
    local stop,phase,hearts,max=s.stop,s.phase,s.pony.hearts,s.pony.maxHearts
    local oldW,oldH=w,h
    s.phase="wave"
    s.meter.resting=J.args({code="LLRR.RR",ticks=601})
    local function open(level,hp,full,n,expected)
        s.stop,s.pony.hearts,s.pony.maxHearts=level-1,hp,full
        s.tally.recent=J.new(0)
        for _=1,n do J.push(s.tally.recent,"LLRR.LL") end
        app:command("resume",nextTime)
        app:command("pause",nextTime)
        for _,size in ipairs({{320,568},{568,320},{1440,900},{460,250},{320,240},{360,200}}) do
            w,h=size[1],size[2]
            local d=render(0)
            local note={}
            local destination=nil
            for i=1,d.n.text do
                local t=d.data.text[i]
                if t.z==108 then
                    table.insert(note,t.value)
                    assert(t.h>=14 and t.x-t.w/2>=0 and t.x+t.w/2<=w)
                    assert(t.y+t.h/2<d:find("resume").y)
                elseif t.value=="Moves" then destination=d:hit(t.x,t.y) end
            end
            assert(table.concat(note," ")==expected,"fan line "..table.concat(note," "))
            if expected~="" then
                assert(destination=="practice","tip named an unreachable menu")
                clearTip(d)
                if n==4 and h==200 then
                    for tick=0,Pony.clips.breathe.span-1,Pony.step do
                        clearTip(app:paint(nextTime+tick/120,w,h))
                    end
                end
            end
        end
        tap("practice")
        assert(app.studio.index==2)
        tap("back")
        assert(app.match.run.tick==held and s.tally.recent.length==n)
    end
    open(100,3,3,1,"")
    open(101,3,3,4,"Fresh #03 in Moves earns a fan to halve a heavy hit.")
    open(101,3,3,1,"Fan eats half a heavy hit. Try Fresh #03 within 3 moves.")
    open(125,3,3,2,"Fan eats half a heavy hit. Try Fresh #03 within 2 moves.")
    open(125,3,3,3,"Fan eats half a heavy hit. Try Fresh #03 next.")
    open(110,2,2,1,"")
    open(110,3,4,1,"")
    s.stop,s.phase,s.pony.hearts,s.pony.maxHearts=stop,phase,hearts,max
    s.tally.recent,s.meter.resting=recent,resting
    w,h=oldW,oldH
end
fanTip()

assert(app.screen=="pause")
tap("resume")
render(0.02)
assert(app.match.run.tick<=held+4)
app:key("ButtonL1",nextTime)
app:key("ButtonA",nextTime)
app:blur(nextTime)
assert(not next(app.match.held))
render(0.08)
tap("pause")
tap("quit")
app:drain(nextTime,emit)
assert(sent[#sent][1]=="leave")
profile.run=ticket.save.run
app:receive("profile",Codec.pack(profile),nextTime)
tap("free")
tap("play")
if app.screen=="guide" then tap("go") end
app:receive("blocked",nil,nextTime)
tap("offline")
tap("new")
tap("fresh")
if app.screen=="guide" then tap("go") end
app:ready(nextTime)
render(0.1)
assert(app.unbanked and app.match.broken)
print("Native player menus, inputs, pause, unbanked fallback and all phrases",count)
