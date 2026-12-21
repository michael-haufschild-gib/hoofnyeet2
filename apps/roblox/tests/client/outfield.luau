local Stage=require("../work/cli/Fury/localview/Stage")
local layout=require("../work/cli/Fury/shared/games_fury_src_controls").furyControls
local pony=require("../work/local/Pony")
local poses=require("../work/local/Resources")
local place=require("../work/cli/Fury/shared/game_combat_paths").placeEnemy
local step=require("../work/cli/Fury/shared/game_tuning").STEP
local Field=require("../work/cli/Fury/localview/Field")
local Draw=require("../work/cli/Fury/localview/Draw")
local J=require("../work/cli/Fury/shared/js")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local enlist=require("../work/cli/Fury/shared/game_combat_scripts").enlist
local strike=require("../work/cli/Fury/shared/game_combat_kick").resolveTap
local drives=require("../work/cli/Fury/shared/game_combat_missiles")
local lane=require("../work/cli/Fury/shared/games_fury_src_view_players_runway")
local skins=require("../work/local/Library")
local screen=Draw.new(skins,{actors=32,loot=20,popups=28,effects=32})
local field=Field.new()

local function entrant(s,side,at)
    return enlist(s,{
        at=at,side=side,kind="grunt",actor="sheep",v=200,hp=1,flips=0,ammo=0,
        cloak=false,wait=false,size=1,path={type="march"},next=0,owner=0,crossed=false,count=0,
    })
end

local function launch(level,side)
    local s=sim.create({seed=611},J.new(0))
    s.phase="wave"
    s.stop=level-1
    s.checkpoint.stop=s.stop
    s.mods.driveSpan=1.5
    s.mods.pierce+=2
    s.mods.rubber=true
    local sheep=entrant(s,side,s.time)
    strike(s,side)
    local drive=s.missiles[0]
    assert(drive.uid==sheep.uid and drive.big and drive.d==91 and drive["end"]==542)
    return s
end

local function frame(s,width,k)
    local m=s.missiles[0]
    local travel=m.d
    screen:begin(width,560)
    field:draw(screen,s,s.time,width/2,370,k)
    assert(screen.over==0 and screen.n.art==1 and m.d==travel)
    local body=screen.data.art[1]
    assert(body.value=="a/sheep" and body.turn==travel*m.side)
    return body
end

local function follow(s,width,k,side)
    local far,base,last=0,0,0
    for tick=1,73 do
        local m=s.missiles[0]
        assert(m.turn==240,"late wave drive did not bank")
        if tick==38 then
            assert(m.bounced and m.side==-side and m.d==60 and m["end"]==510)
            far,last=0,0
        end
        local body=frame(s,width,k)
        local d=drives.drivePosition(m)
        local depth=lane.laneDepth(width/(2*k),d)
        local x=(body.x-width/2)*m.side
        assert(math.abs(x-(d-depth)*k)<1e-6,"missile body missed the collision tip")
        assert(math.abs(body.y-(370-(46+lane.laneRise(depth))*k))<1e-6,"wrong bank height")
        assert(x>far and x+body.w/2<width/2 and body.y>body.h/2)
        if tick==1 then base=body.h end
        if d<=240 then assert(body.h==base)
        else assert(body.h<last and body.h>=base*0.56) end
        far,last=x,body.h
        drives.stepMissiles(s)
        if tick==37 or tick==73 then
            assert(drives.drivePosition(m)==372 and last<base*0.60)
        end
    end
    assert(s.missiles.length==0)
end

local function hit(s,uid)
    for _,ev in J.iter(s.events) do
        if ev.type=="kill" and ev.uid==uid then return ev end
    end
    error("missing kill for "..uid)
end

local function contacts(side)
    local s=launch(41,side)
    local stage=Stage.new(pony,poses,{loot=2,popups=2,effects=5})
    local impact=stage.impact
    local own=hit(s,s.missiles[0].uid)
    stage:event(s,own)
    screen:begin(320,560)
    stage:draw(screen,s,s.time,layout({width=320,height=560,safe={top=0,left=0,right=0,bottom=0}}))
    local images=0
    for i=1,screen.n.art do
        if screen.data.art[i].value=="a/sheep" then images+=1 end
    end
    assert(images==1,"one driven body must own the whole throw")
    screen:begin(320,560)
    impact:draw(screen,s.step,160,370,320/548)
    assert(screen.n.art==0,"the same sheep flew out twice")
    assert(screen.n.box==5 and screen.n.text==1,"the first strike still scores")
    local last=entrant(s,side,1)
    last.kind,last.path,last.ammo="thrower",{type="hold",d=372},1
    place(last,s.time)
    place(last,s.time+step)
    for _=1,37 do
        s.step+=1
        s.time=s.step*step
        drives.stepMissiles(s)
        if s.enemies.length==0 then break end
    end
    local victim=hit(s,last.uid)
    assert(victim.cause=="drive" and victim.x==372*side)
    stage:event(s,victim)
    for _,size in ipairs({{320,320/548},{1440,1.2}}) do
        local w,k=size[1],size[2]
        local span=w/(2*k)
        local depth=lane.approachDepth(last,span,372)
        local rise=lane.approachFloor(last,lane.approachLane(s,last),depth,372,span)
        local x=w/2+side*(372-depth)*k
        local y=370-(last.y+44-rise)*k
        screen:begin(w,560)
        impact:draw(screen,s.step,w/2,370,k)
        assert(screen.n.art==1 and screen.n.box==5 and screen.over==0)
        local body=screen.data.art[1]
        assert(math.abs(body.x-x)<1e-6 and body.x>0 and body.x<w,"victim left the visible bank")
        assert(math.abs(body.y-y+10*k)<1e-6)
        local label=screen.data.text[2]
        assert(label.value=="+"..victim.points and math.abs(label.x-math.clamp(x,47,w-47))<1e-6)
        for i=1,5 do
            local chip=screen.data.box[i]
            assert(math.abs(chip.x-x)<1e-6 and math.abs(chip.y-y)<1e-6,"orphaned chips")
        end
    end
    stage:event(s,{type="hurt",side=side})
    screen:begin(320,560)
    impact:draw(screen,s.step,160,370,320/548)
    for i=1,5 do
        local chip=screen.data.box[i]
        assert(chip.x==160 and chip.y==370-68*(320/548),"reused chip retained a lane")
    end
end

for _,side in ipairs({-1,1}) do
    contacts(side)
    local early=launch(40,side)
    for _=1,16 do drives.stepMissiles(early) end
    local flat=frame(early,320,320/548)
    local m=early.missiles[0]
    assert(not m.turn and flat.x==160+m.d*side*(320/548) and flat.y==370-flat.h*0.71)
    follow(launch(41,side),320,320/548,side)
    follow(launch(75,side),1440,1.2,side)
end
print("Outfield followed 292 live drive and rebound poses plus both straight openers")

local function advance(s,...)
    local events=J.new(0)
    sim.step(s,J.args(...),events)
    return events
end

local function onTicket(events,kind,uid)
    for _,event in J.iter(events) do
        if event.type==kind and event.uid==uid then return true end
    end
    return false
end

local function paired()
    local s=sim.create({seed=11},J.new(0))
    s.stop,s.phase=30,"wave"
    local a,b=entrant(s,-1,0.42),entrant(s,1,0.42)
    a.hard,b.hard,a.riders,b.riders=true,true,4,4
    local stage=Stage.new(pony,poses)
    local function panel(w,h,left,right)
        local fit=layout({width=w,height=h,safe={top=0,left=0,right=0,bottom=0}})
        local before=s.step
        screen:begin(w,h)
        stage:draw(screen,s,s.time,fit)
        local tags,plates={},{}
        for i=1,screen.n.text do
            local t=screen.data.text[i]
            if t.z==41 then
                local side=if t.x<w/2 then -1 else 1
                local e=if side==-1 then a else b
                local mark=if e.rung then "OPEN" elseif e.dent then "DENT" else "TIN"
                assert(t.value==mark.." +4","missing rider count on "..t.value)
                assert(t.w>=66 and t.x-t.w/2>=0 and t.x+t.w/2<=w,"unreadable stack")
                plates[side]=true
            end
            if t.value=="WAIT" or t.value=="×3" or t.value=="×2" then
                local key=screen:hit(t.x,t.y)
                assert(key=="L" or key=="R","a brace cue must belong to a kicking foot")
                assert(not tags[key] and t.h>=10,"duplicate or unreadable count")
                local pad=fit.pads[key]
                assert(t.x-t.w/2>=pad.x and t.x+t.w/2<=pad.x+pad.w)
                tags[key]=t.value
            end
        end
        assert(tags.L==left and tags.R==right,"tick "..s.step.." left "..tostring(tags.L).." right "..tostring(tags.R))
        assert(plates[-1] and (plates[1] or s.step==57))
        assert(s.step==before and screen.over==0)
    end
    advance(s,"L","R")
    panel(320,568,"WAIT","WAIT")
    while s.step<36 do advance(s) end
    panel(320,568,"×3","×3")
    panel(568,320,"×3","×3")
    panel(1280,720,"×3","×3")
    assert(onTicket(advance(s,"R"),"clang",b.uid) and b.dent and not a.dent)
    panel(568,320,"×3","×2")
    while s.step<46 do advance(s) end
    local clanged=advance(s,"L","R")
    assert(onTicket(clanged,"clang",a.uid) and onTicket(clanged,"clang",b.uid))
    assert(s.tally.hits==0 and b.rung==s.pony.scuffedUntil[1] and not b.shove.span)
    panel(320,568,"×2",nil)
    while s.step<56 do advance(s) end
    assert(onTicket(advance(s,"L","R"),"hit",b.uid))
    panel(320,568,nil,nil)
end
paired()
local function overdue(side,key)
    local s=sim.create({seed=611},J.new(0))
    s.stop,s.checkpoint.stop,s.phase=99,99,"wave"
    s.step,s.time=7001,7001*step
    local tin=entrant(s,side,s.time+0.18)
    tin.hard,tin.riders,tin.v=true,6,1400
    advance(s,key)
    while s.step<7030 do advance(s) end
    assert(onTicket(advance(s,key),"clang",tin.uid) and tin.dent)
    while s.step<7055 do advance(s) end
    assert(onTicket(advance(s,key),"clang",tin.uid))
    assert(tin.shove.span==16.5*step)
    advance(s,key)
    while s.step<7064 do advance(s) end
    assert(onTicket(advance(s),"hit",tin.uid) and s.tally.hurts==0)
end
overdue(-1,"L")
overdue(1,"R")
print("Both pads forecast the actual two-clang stacks across three layouts")

local realms=require("../work/cli/Fury/shared/game_content_realms")
local charge=require("../work/cli/Fury/shared/game_combat_charge")
local heat=0xff372a
local function tracks(s,width,k)
    screen:prepareTreads(s)
    screen:begin(width,560)
    field:draw(screen,s,s.time,width/2,370,k)
    assert(screen.over==0)
    local left,right,shot=0,0,nil
    local prev=nil
    for i=1,screen.n.text do assert(screen.data.text[i].color~=heat) end
    for i=1,screen.n.tread do
        local mark=screen.data.tread[i]
        assert(mark.h>=12 and mark.value=="V" and mark.color==heat)
        if not prev then prev=mark continue end
        local x=(prev.x+mark.x)*0.5
        local y=(prev.y+mark.y)*0.5
        local victim=nil
        for n=1,screen.n.art do
            local body=screen.data.art[n]
            if math.abs(body.x-x)<0.0001 and body.z==mark.z+1 then victim=body end
        end
        assert(victim and y>victim.y and prev.turn*mark.turn<0 and mark.alpha==victim.alpha,"teeth detached from carrier")
        if x<width/2 then left+=1 else right+=1 end
        if victim.z==38 and not shot then shot=y end
        prev=nil
    end
    assert(not prev,"unpaired tooth")
    return left,right,shot
end

local function loads()
    local s=sim.create({seed=11},J.new(0))
    s.phase="wave"
    local a,b=entrant(s,-1,0.42),entrant(s,1,0.42)
    a.hard,b.hard,a.riders,b.riders=true,true,6,5
    local function look(level,hearts,max,left,right)
        s.stop,s.pony.hearts,s.pony.maxHearts=level-1,hearts,max
        for _,w in ipairs({320,568,1280}) do
            local l,r=tracks(s,w,math.min(w/548,1.35))
            assert(l==left and r==right,"false warning level "..level.." got "..l.."/"..r)
        end
    end
    look(45,3,3,0,0)
    look(84,3,3,0,0)
    look(85,3,3,1,0)
    look(96,3,3,1,0)
    look(97,3,3,1,1)
    look(97,2,3,0,0)
    look(97,2,2,0,0)
    a.hard=false
    look(97,3,3,0,1)
    s.tally.recent=J.args("LRXLL.RX")
    look(97,3,3,0,1)
    look(101,3,3,0,0)
    s.tally.recent=nil
    look(101,3,3,0,1)
    b.crossed=true
    look(101,3,3,0,0)
end

local function charges()
    local tally=sim.create({seed=11},J.new(0)).tally
    local s=sim.create({seed=11,resume={seed=11,stop=109,tries=0,perks=J.new(0),tally=tally}},J.new(0))
    s.phase,s.wave="wave",realms.WAVES-1
    for _=1,60 do advance(s) if s.enemies.length>0 then break end end
    local host=s.enemies[0]
    assert(host.kind=="boss")
    local shot=nil
    for _=1,240 do
        advance(s)
        for _,e in J.iter(s.enemies) do
            if e.kind=="shot" and e.owner==host.uid then shot=e break end
        end
        if shot then break end
    end
    assert(shot)
    shot.hard=false
    s.pony.hearts,s.pony.maxHearts=3,3
    for _=1,20 do advance(s) end
    local l,r,y=tracks(s,580,1)
    assert(host.path.type=="hold" and l+r==1 and y,"a waiting boss must not claim a tread")
    for _=1,30 do advance(s) end
    local both,near,up=tracks(s,580,1)
    assert(host.path.type=="lunge" and both+near==3 and up<y-45,"rising round lost its teeth")
    local cost=require("../work/cli/Fury/shared/game_types_special").specialCost(s.stop)
    s.tally.hits=cost
    s.meter.special={id="copter",atHit=cost,startTick=s.step,caught=J.new(0),footwork={code="LLRR.LL",side=1}}
    assert(charge.redeemSpecial(s,s.meter.special) and charge.specialCharge(s)==cost)
    s.meter.special=nil
    l,r=tracks(s,580,1)
    assert(l+r==0 and s.pony.hearts==3,"fan did not lift both warnings")
    s.tally.recent=J.args("LLRR.LL","LLRR.LL","LLRR.LL","LLRR.LL")
    l,r=tracks(s,580,1)
    assert(l+r==3,"spent fan retained in display")
end
loads()
charges()
print("Both crush lanes, height of a released round, boss charge and paid fan cover")
