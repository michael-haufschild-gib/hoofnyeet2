local Stage=require("../work/cli/Fury/localview/Stage")
local Draw=require("../work/cli/Fury/localview/Draw")
local controls=require("../work/cli/Fury/shared/games_fury_src_controls").furyControls
local J=require("../work/cli/Fury/shared/js")
local T=require("../work/cli/Fury/shared/game_tuning")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local slay=require("../work/cli/Fury/shared/game_combat_slay")
local rig=require("../work/local/Pony")
local poses=require("../work/local/Resources")
local library=require("../work/local/Library")
local view={width=390,height=844,safe={left=0,right=0,top=0,bottom=0}}
local layout=controls(view,"mobile")
local screen=Draw.new(library,{actors=32,loot=20,popups=28,effects=32})
local stage=Stage.new(rig,poses)
local s=sim.create({seed=11},J.new(0))
s.stop=19
s.phase="wave"
s.step=283
s.time=s.step*T.STEP
slay.startRampage(s,T.RAMPAGE_TIME)

local function capture(offset,active)
    s.step=283+offset
    s.time=s.step*T.STEP
    assert(slay.rampage(s)==active)
    screen:begin(view.width,view.height)
    stage:draw(screen,s,s.time,layout)
    local visible=0
    for i=1,screen.n.text do
        if screen.data.text[i].value=="RAMPAGE!" then visible+=1 end
    end
    local expected=if active then 2 else 0
    assert(screen.over==0 and visible==expected,"headline and POWER subtitle disagree at "..s.step)
    local pose=stage.pony:stance(s,s.step)
    assert(pose==(if active then "rampage" else "breathe"),"wrong pony stance at "..s.step)
end
capture(959,true)
capture(960,false)
capture(961,false)
print("Both native Rage labels and pony stance end on the first inactive tick",1243)

local strike=require("../work/cli/Fury/shared/game_combat_kick").resolveTap
local enlist=require("../work/cli/Fury/shared/game_combat_scripts").enlist
local function entrant(state,at,side)
    enlist(state,{
        at=at or state.time+0.035,side=side or 1,kind="grunt",actor="sheep",v=200,hp=1,flips=0,ammo=0,
        cloak=false,wait=false,size=1,path={type="march"},next=0,owner=0,crossed=false,count=0,
    })
end

local function landmark(state,tick,count)
    state.step=tick
    state.time=tick*T.STEP
    J.resize(state.events,0)
    for _=1,count do entrant(state) end
    strike(state,if count>0 then 1 else -1)
    local gifts=0
    for _,ev in J.iter(state.events) do
        if ev.type=="proc" and ev.perk=="vows" then gifts+=1 end
    end
    return gifts
end

local function carry(perks)
    local start=sim.create({seed=11,perks=perks},J.new(0))
    start.checkpoint.tally.perfects=72
    start.checkpoint.tally.hits=83
    local state=sim.create({seed=11,resume=start.checkpoint},J.new(0))
    state.phase="wave"
    assert(landmark(state,20,1)==0)
    assert(landmark(state,70,0)==0)
    assert(landmark(state,185,1)==0)
    assert(state.tally.perfects==74)
    state.wave+=1
    return state
end
local plain=carry(J.new(0))
local gift=carry(J.args("vows"))
assert(gift.meter.rage==plain.meter.rage)
assert(landmark(plain,235,3)==0 and landmark(gift,235,3)==1)
assert(gift.tally.perfects==75 and math.round(1000*(gift.meter.rage-plain.meter.rage))==100)
assert(landmark(gift,300,1)==0 and gift.tally.perfects==76)

local idle=sim.create({seed=11,perks=J.args("vows","disco","honey")},J.new(0))
idle.meter.rage=1
local out=J.new(0)
local quiet=J.new(0)
for tick=1,222 do
    J.resize(out,0)
    sim.step(idle,if tick==145 then J.args("L") else quiet,out)
    for _,event in J.iter(out) do
        assert(event.type~="proc" and event.type~="rampage","unearned opening")
    end
    assert(idle.meter.rage==1 and idle.meter["until"]==0)
end
assert(idle.phase=="wave" and idle.tally.whiffs==1)
entrant(idle)
J.resize(out,0)
sim.step(idle,J.args("R"),out)
assert(idle.meter.rage==0 and idle.meter.stretch==0)
assert(idle.meter["until"]-idle.time==12)
print("Third Perfect pays once across whiff, wave and cleave. Full Rage waits for contact",idle.step)

local place=require("../work/cli/Fury/shared/game_combat_paths").placeEnemy
local function entrance(width,height,side)
    local viewport={width=width,height=height,safe=view.safe}
    local plot=controls(viewport,"mobile",false)
    local live=sim.create({seed=11},J.new(0))
    live.phase="wave"
    local sheet=Stage.new(rig,poses)
    slay.startRampage(live,T.RAMPAGE_TIME)
    local sheep=enlist(live,{
        at=(T.SPAWN-T.STRIKE)/240,side=side,kind="grunt",actor="sheep",v=240,hp=1,flips=0,ammo=0,
        cloak=false,wait=false,size=1.6,path={type="march"},next=0,owner=0,crossed=false,count=0,
    })
    local last,edge=nil,nil
    local endTick=math.round(sheep.at/T.STEP)
    for tick=0,endTick,2 do
        live.step,live.time=tick,tick*T.STEP
        place(sheep,live.time)
        screen:begin(width,height)
        sheet:draw(screen,live,live.time,plot)
        for i=1,screen.n.art do
            local c=screen.data.art[i]
            if c.value=="a/sheep" or c.value=="~a/sheep" then
                local x=side*(c.x-width/2)
                if tick==0 then assert(x-c.w/2>=width/2,"Rampage entrant born on-screen at "..width) end
                if last then assert(x<last,"march changed direction before contact") end
                if not edge and x-c.w/2<width/2 then
                    assert(x>width/2,"first sight skipped the edge")
                    edge=tick
                end
                last=x
            end
        end
    end
    assert(edge and edge>0 and sheep.d==T.STRIKE and screen.over==0)
    local post=side*last
    local center=width/2
    local pin=false
    for i=1,screen.n.box do
        local c=screen.data.box[i]
        if c.w==3 and c.h>5 and c.z==14 and (c.x-center)*side>0 then
            pin=math.abs((c.x-center)*T.STRIKE/live.mods.reach-post)<1e-5
        end
    end
    assert(pin,"changed the strike relative to the marked goalpost")
end
for _,size in ipairs({{320,568},{844,390},{1440,900},{1720,720}}) do
    for _,side in ipairs({-1,1}) do entrance(size[1],size[2],side) end
end
print("Both Rampage flanks cross from outside and converge on the strike without skipping a post")

local stepMissiles=require("../work/cli/Fury/shared/game_combat_missiles").stepMissiles
local function crossing()
    local live=sim.create({seed=11},J.new(0))
    live.phase="wave"
    live.mods.driveSpan=1.5
    live.mods.pierce+=2
    entrant(live)
    strike(live,1)
    local drive=assert(live.missiles[0])
    for _=1,26 do stepMissiles(live) end
    local mark=drive.d+T.DRIVE_SPEED*T.STEP
    entrant(live)
    local target=assert(live.enemies[0])
    target.path={type="hold",d=mark}
    place(target,live.time)
    local sheet=Stage.new(rig,poses)
    local field=sheet.field
    screen:begin(844,390)
    field:draw(screen,live,live.time,422,285,0.7)
    local point=screen.data.art[1].x
    assert(point>422+mark*0.7 and point<844,"approach too short for the wide frame")
    J.resize(live.events,0)
    stepMissiles(live)
    assert(live.enemies.length==0 and drive.d==mark)
    for _,ev in J.iter(live.events) do sheet:event(live,ev) end
    screen:begin(844,390)
    field:draw(screen,live,live.time,422,285,0.7)
    assert(screen.n.art==1 and screen.data.art[1].x==point,"drive missed the target")
    screen:begin(844,390)
    sheet.impact:draw(screen,live.step,422,285,0.7)
    assert(screen.n.box==5 and screen.n.art==1)
    assert(screen.data.art[1].x==point and screen.data.box[1].x==point,"debris left the impact")
    assert(screen.data.text[1].x==point,"score left the impact")
end
crossing()
print("Far-lane drive, target, spray and score all occupy the collision point")

local Gallery=require("../work/cli/Fury/kiln/Gallery")
local function seating(stop)
    local events=J.new(0)
    local resume=sim.create({seed=11},events).checkpoint
    resume.stop,resume.rage=stop,1
    local live=sim.create({seed=11,resume=resume},events)
    live.phase="wave"
    local pages=Gallery.new(library,nil)
    pages:plan({match={state=live},screen="arena"})
    -- An ordinary distant sheep keeps the road open until the rush is over.
    entrant(live,15,-1)
    entrant(live,0.025,1)
    J.resize(events,0)
    sim.step(live,J.args("R"),events)
    assert(slay.rampage(live))
    local total,high=0,0
    for _=1,1200 do
        J.resize(events,0)
        sim.step(live,quiet,events)
        local count=0
        for _,e in J.iter(live.enemies) do
            if not e.parade then continue end
            count+=1
            assert(slay.rampage(live),"late visitor at stop "..stop)
            if e.born~=live.time then continue end
            total+=1
            assert(math.abs(e.d-T.SPAWN)<1e-7)
            local cell=assert(library.index["a/"..e.actor],e.actor)
            assert(pages.wanted[cell[1]],"missing opening page "..e.actor)
            local flip=library.index["~a/"..e.actor]
            if flip then assert(pages.wanted[flip[1]],"missing mirror "..e.actor) end
        end
        high=math.max(high,count)
    end
    assert(not slay.rampage(live) and live.tally.hurts==0 and high<=5)
    return total
end
for level,expected in ipairs({28,30,29,20,21,15,16,0}) do
    assert(seating(level-1)==expected,"wrong intake on level "..level)
end
print("Pages reserved before the first kick cover 159 arrivals on levels 1–7 and no bonus arrivals on level 8")
