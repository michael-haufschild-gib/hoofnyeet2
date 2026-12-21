local J=require("../work/cli/Fury/shared/js")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local tuning=require("../work/cli/Fury/shared/game_tuning")
local music=require("../work/cli/Fury/shared/game_chart_music")
local grade=require("../work/cli/Fury/shared/game_gear_rank").gradeLevel
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local App=require("../work/cli/Fury/kiln/App")
local Replay=require("../work/cli/Server/Replay")
local Codec=require("../work/cli/Fury/bank/Codec")
local Pony=require("../work/local/Pony")
local poses=require("../work/local/Resources")
local lib=require("../work/local/Library")
local shows=require("../work/Showbook")
shows.clips=require("../work/performances")
local app=App.new(lib,Pony,poses,{actors=32,loot=20,popups=28,effects=32,show=shows.peak},shows)
local now=100
local width,height=390,844
local function draw(delta)
    now+=delta or 0
    local d=app:paint(now,width,height,"mobile")
    assert(d.over==0)
    for i=1,d.buttons do
        local z=d.zones[i]
        assert(z.r>z.x and z.b>z.y and z.x>=0 and z.r<=width and z.y>=0 and z.b<=height,z.key)
        for j=1,i-1 do
            local v=d.zones[j]
            assert(z.x>=v.r or z.r<=v.x or z.y>=v.b or z.b<=v.y,z.key.." overlaps "..v.key)
        end
    end
    return d
end
local function tap(name)
    local d=draw()
    local zone=assert(d:find(name),app.screen.."/"..name)
    app:contact("finger","Touch",(zone.x+zone.r)/2,(zone.y+zone.b)/2,now)
    app:release("finger",now)
end
local function home(level,seed)
    local save=Save.fresh()
    save.bestWorlds=220
    if level then
        save.run={seed=seed,stop=level-1,tries=0,perks=J.new(0),tally=sim.create({seed=seed},J.new(0)).tally}
    end
    app:receive("profile",Codec.pack(save),now)
    assert(app.screen=="title")
    return save
end
local function controls(available)
    assert((draw():find("practice")~=nil)==available)
    if not available then
        app:command("practice",now)
        assert(not app.studio)
    end
    tap("controls")
    local d=draw()
    local shown=false
    for i=1,d.n.text do
        local line=d.data.text[i].value
        if string.find(line,"POWER") then shown=true end
        if not available then assert(not string.find(line,"partner") and not string.find(line,"Moves")) end
    end
    assert(shown==available)
    tap("back")
end
local function begin(level,mode)
    local save=home(level,11)
    tap(mode)
    if mode=="new" then tap("fresh") mode="fresh"
    elseif mode=="free" then tap("play") mode={freeLevel=1} end
    if app.screen=="guide" then tap("go") end
    local ticket=Replay.issue(31,"lessons",mode,save,11,now,0,lib.release)
    app:receive("ticket",Codec.pack(ticket),now)
    app:ready(now)
    draw()
    return app.match.state
end
home()
controls(false)
home(19,11)
controls(false)
for _,row in ipairs({{20,11,1},{23,11,1},{24,11,2},{196,11,49},{196,12,50}}) do
    local level,seed,earned=table.unpack(row)
    home(level,seed)
    controls(true)
    tap("practice")
    assert(app.studio.index==0 and app.studio.limit==earned and not draw():find("song"))
    if earned>1 then
        tap("prev")
        assert(app.studio.index==earned-1)
        tap("next")
        assert(app.studio.index==0)
    else
        assert(not draw():find("prev") and not draw():find("next"))
        app:command("next",now)
        assert(app.studio.index==0)
    end
    tap("back")
end
for _,mode in ipairs({"free","new"}) do
    local s=begin(197,mode)
    assert(s.stop==0 and not draw():find("P"))
    for _,key in ipairs({"E","Down","ButtonL2"}) do
        app:key(key,now+0.001)
        assert(not app.match.held[key])
        app:release(key,now+0.002)
    end
    draw(0.03)
    assert(#app.match.edges==0)
    tap("pause")
    controls(false)
    tap("resume")
    assert(not draw():find("P"))
end
local function sizes(check,song)
    for _,size in ipairs({{320,568},{390,844},{568,320},{1024,768},{1440,900},{360,200}}) do
        width,height=size[1],size[2]
        check(song)
    end
end
local function inspect(index)
    local phase=app.match.state.phase
    local tick=app.match.run.tick
    local offers=app.match.state.offer
    sizes(function() assert(draw():find("details")) end)
    app.reducedMotion=phase=="travel"
    if phase=="clear" then app:key("ButtonX",now)
    else tap("details") end
    assert(app.screen=="practice" and app.studio.index==index and app.studio.limit==index+1)
    assert(app.match.run.paused and draw():find("learn"))
    if phase=="pick" then
        shows.ready=nil
        shows.blocked=true
        assert(draw():find("learn") and draw():find("back") and draw():find("reload"))
        tap("reload")
        assert(app.reload and app.match.run.paused)
        app.reload=nil
        shows.blocked=nil
    end
    shows.ready=app.studio.figure.code
    draw()
    assert(app.studio.preview==(if app.reducedMotion then "Play" else "Stop"))
    assert(draw():find("reel") and draw():find("learn") and draw():find("back"))
    tap("reel")
    if app.reducedMotion then
        assert(app.studio.preview=="Stop")
        tap("reel")
    end
    assert(app.studio.preview=="Replay")
    tap("reel")
    assert(app.studio.preview=="Stop")
    draw(10)
    assert(app.studio.preview=="Replay")
    if phase=="clear" then
        app:key("DPadLeft",now)
        assert(app.draw.zones[app.draw.selected].key=="learn")
        app:key("ButtonA",now)
        app:release("ButtonA",now)
        assert(not app.studio.preview,"A must confirm the selected Practice button")
    elseif phase=="travel" then
        app:key("Left",now)
        assert(app.draw.zones[app.draw.selected].key=="learn")
        app:key("Return",now)
    else tap("learn") end
    assert(draw():find("P") and app.studio.index==index)
    draw(18)
    assert(app.studio.round.mode=="ready" and not draw():find("song"))
    tap("back")
    assert(app.match.run.paused and draw():find("learn") and app.studio.index==index)
    tap("back")
    assert(not app.match.run.paused and app.match.run.tick==tick and app.match.state.offer==offers)
    assert(app.match.state.phase==phase)
    assert(app.screen==(if phase=="pick" then "pick" else "arena"))
    draw(0.02)
    assert(app.match.run.tick<=tick+3)
end
for _,level in ipairs({19,23,25}) do
    local s=begin(level,"continue")
    assert((draw():find("P")~=nil)==(level>=20))
    assert(not draw():find("details"))
    grade(s)
    s.phase="clear"
    s.since=s.time-tuning.KNOCKOUT_TIME+tuning.STEP
    assert(not draw():find("details"))
    s.since=s.time-tuning.KNOCKOUT_TIME
    local i=if level==19 then 0 elseif level==23 then 1 else 2
    inspect(i)
    s.since=s.time-10
    draw(0.025)
    assert(s.phase=="pick")
    local waiting,options=app.match.run.tick,s.offer
    app:key("ButtonStart",now)
    assert(app.screen=="pause" and draw():find("resume") and not draw():find("restart"))
    draw(1)
    assert(app.match.run.tick==waiting)
    app:key("ButtonStart",now)
    assert(app.screen=="pick" and not app.match.run.paused and s.offer==options)
    inspect(i)
    if level==19 then
        app:key("ButtonA",now)
        app:release("ButtonA",now)
        assert(app.match.awaiting and not app.studio)
    else tap("pick0") end
    draw(0.02)
    draw(0.02)
    assert(s.phase=="travel")
    inspect(i)
    s.since=s.time-10
    draw(0.03)
    assert(s.stop==level and s.phase=="intro")
    assert(not draw():find("details") and draw():find("P"))
    tap("pause")
    controls(true)
    tap("practice")
    assert(app.studio.limit==i+1)
    tap("back")
    tap("resume")
end
local title,fast=music.trackBeat(music.TITLE_TRACK,1),music.trackBeat("candy",1.04*1.2*1.1)
local steady=music.trackBeat("boss-act2",1)
assert(math.abs(60/fast-219.648)<0.0001 and 60/steady==172)
local function tempos(song)
    local fight=begin(47,"continue")
    fight.grid.beat=song
    tap("pause")
    local tick=app.match.run.tick
    tap("practice")
    local room=app.studio
    assert(not draw():find("song") and not draw():find("speed"))
    tap("watch")
    draw(40*tuning.STEP)
    assert(room.round.mode=="watch" and room.round.slot==2)
    tap("reset")
    room:down("left","L",now)
    tap("reset")
    room:down("right","R",now+0.002)
    local first=room.round.tape[0]
    assert(first.key=="R" and J.nilish(first.held),"held kick crossed a reset")
    tap("back")
    assert(app.match.run.paused and app.match.run.tick==tick and fight.grid.beat==song)
    tap("practice")
    assert(app.studio.round.mode=="ready" and not draw():find("song"))
    tap("back")
    tap("resume")
end
sizes(tempos,steady)
sizes(tempos,fast)
local swapped=begin(30,"continue")
swapped.phase="travel"
swapped.since=swapped.time
assert(draw():find("details") and not app.match.run.paused)
app:key("Return",now)
assert(app.studio.figure.code==shows.order[4])
draw()
app:key("ButtonB",now)
assert(app.screen=="arena" and not app.match.run.paused)
swapped.since=swapped.time-10
draw(0.02)
assert(swapped.phase=="demolition" and not draw():find("details"))
app:command("details",now)
assert(not app.match.run.paused and not app.studio)
local plain=begin(22,"continue")
grade(plain)
plain.phase="clear"
assert(not draw():find("details"))
app:command("details",now)
assert(not app.studio and not app.match.run.paused)
local demo=begin(15,"continue")
demo.phase="travel"
demo.since=demo.time-10
draw(0.02)
assert(demo.phase=="demolition")
assert(draw():find("L") and draw():find("R") and not draw():find("S") and not draw():find("P"))
local Lesson=require("../work/cli/Fury/localview/Lesson")
local function poster(room,d)
    d:begin(width,height)
    room:draw(d,app.layout,now,app.hero)
    assert(d.over==0 and d:find("reel") and d:find("back") and d:find("learn"))
    local ink={}
    local visible=0
    local top=math.min(height*0.145,95)
    local lower=height-math.min(58,math.max(38,height*0.12))-math.min(70,height*0.13)-math.min(71,math.max(33,height*0.135))-14
    for i=1,d.n.art do
        local c=d.data.art[i]
        if c.z==59 and c.x+c.w*0.5>0 and c.x-c.w*0.5<width and c.y+c.h*0.5>top and c.y-c.h*0.5<lower then
            visible+=1
        end
        table.insert(ink,table.concat({c.value,c.x,c.y,c.w,c.h,c.turn},"/"))
    end
    assert(visible>0,room.figure.code.." clipped on "..width.."x"..height)
    return table.concat(ink,";")
end
width,height=320,568
for i,code in ipairs(shows.order) do
    shows.ready=code
    local still=Lesson.new(nil,now,shows,i,nil,"Play")
    local auto=Lesson.new(nil,now,shows,i,nil,"Stop")
    local first=poster(still,app.draw)
    now+=7
    assert(first==poster(still,app.draw))
    app.draw:begin(width,height)
    auto:draw(app.draw,app.layout,now,app.hero)
    now+=7
    assert(first==poster(auto,app.draw) and auto.preview=="Replay")
    width,height=height,width
    poster(auto,app.draw)
    width,height=height,width
    now+=0.445
    assert(first==poster(auto,app.draw))
    for _,size in ipairs({{390,844},{460,250},{1440,900}}) do
        width,height=size[1],size[2]
        assert(poster(still,app.draw)==poster(auto,app.draw))
    end
    width,height=320,568
end
print("All 50 auto and reduced posters hold the same strike across resize")
print("Title checkpoint, Free Play, Fresh, award details, paused preview, travel and first demolition verified")
