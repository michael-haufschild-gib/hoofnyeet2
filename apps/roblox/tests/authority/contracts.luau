local path = "Fury rules"
local J = require("../work/cli/Fury/shared/js")
local sim = require("../work/cli/Fury/shared/game_def").furySim
local Runner = require("../work/cli/Fury/shared/core_runner").Runner
local Chords = require("../work/cli/Fury/shared/packages_platform_src_chords").InputChords
local Input = require("../work/cli/Fury/shared/games_fury_src_input")
local Boot = require("../work/cli/Fury/shared/games_fury_src_ui_selection")
local Practice = require("../work/cli/Fury/shared/games_fury_src_ui_moves_rehearsal")
local rules = require("../work/cli/Fury/shared/game_footwork")
local Save = require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local graph = require("../work/cli/Fury/shared/Native")
local Cues = require("../work/cli/Fury/shared/games_fury_src_audio_cues").FURY_CUES

local layout=require("../work/cli/Fury/shared/games_fury_src_save_keyboard")
local mapped=Input.keyboardActions(layout.FACTORY_KEYS)
local count=0
for _,pad in J.iter(layout.KEY_ROWS) do
    for _,key in J.iter(layout.FACTORY_KEYS[pad]) do
        local value=if pad=="S" then "sDown" else pad
        assert(mapped[key.code]==value and Input.FURY_INPUT.keys[key.code]==value,key.code)
        assert(Practice.practiceKey(key.code)==pad,key.code)
        count+=1
    end
end
assert(count==8)
local personal=table.clone(layout.FACTORY_KEYS)
personal.L=J.args({code="KeyQ",label="Ä"},personal.L[1])
local nextKeys=Input.keyboardActions(personal)
assert(Practice.practiceKey("KeyQ",nextKeys)=="L" and not nextKeys.KeyA)
assert(Practice.actionSymbol("L",personal)=="Ä" and mapped.KeyA=="L")
local p=Chords(Input.FURY_CHORDS)
assert(p.press(1,'L',0)=='L')
local chord=p.press(2,'R',Input.FURY_CHORDS.gapMs)
assert(chord.held=='L' and chord.key=='R')
assert(p.clear()=='cancel')
assert(p.press(3,'sDown',100)=='sDown')
assert(p.press(4,'sDown',101)=='sDown')
assert(p.release(3)==nil and p.release(4)=='sUp')
assert(p.press(5,'sDown',200)=='sDown')
assert(p.press(6,'P',201).held=='S' and p.release(5,true)=='cancel')

local save=Save.fresh()
local plan=Boot.planRun({freeLevel=1},save,7127)
assert(plan.free and plan.seed==7127)
assert(plan.resume==J.null)
assert(Practice.practiceKey("KeyW")=="S" and Practice.practiceKey("KeyS")=="P")
local practice=Practice.PracticeFingers()
local turn={mode="ready"}
for i,key in ipairs({"L","L","P","S"}) do
    local edge=practice.down(i,key,100+(i-1)*250,"key")
    turn=Practice.practicePress(rules.FOOTWORK[0],turn,edge)
    practice.up(i)
end
assert(turn.call.kind=="complete",turn.call.kind)
assert(Cues.on.windup.sound({}, {phase="wave"})=="warning")
assert(Cues.on.windup.sound({}, {phase="clear"})==J.null)
assert(graph.key({b=J.args(1,2),a=J.null})==graph.key({a=J.null,b=J.args(1,2)}))
assert(graph.key(J.new(0))~=graph.key({}))

local now,offset=1,0
local clock={
    now=function() return now-offset end, at=function(t) return t/1000-offset end,
    rebase=function(t) offset=now-t end,
}
local sent={}
local writer={input=function(tick,action) table.insert(sent,{tick,action}) end,stepped=function() end}
local state=sim.create(Boot.optionsFor(plan,save),J.new(0))
assert(not state.tutorial)
local run=Runner(sim,state,{clock=clock,log=writer,stall="play-on"})
local function see() end
for i=1,18 do run.input(if i%2==0 then "R" else "L",1000+i*1000/sim.hz) end
now=1.16
assert(run.frame(see).stepped==19)
for i=1,18 do assert(sent[i][1]==i and sent[i][2]==(if i%2==0 then "R" else "L"),"input "..i) end
run.input("P",1321)
run.input("sDown",1328)
now=2
assert(run.frame(see).stall=="rebased")
now+=0.01
assert(run.frame(see).stepped==1)
assert(sent[19][1]==20 and sent[19][2]=="P" and sent[20][1]==20 and sent[20][2]=="sDown")
run.input("L",now*1000+1)
run.pause("user")
now+=0.5
assert(run.frame(see).stepped==0 and run.paused and run.pending==0)
run.resume("cancel")
run.input("R",now*1000-2)
now+=0.02
assert(run.frame(see).stepped==2 and sent[21][1]==21 and sent[21][2]=="cancel" and #sent==21)
print(path,sim.rules,Save.version,"shared runner, chord, boot, cue and rehearsal contracts passed")

local Demo=require("../work/cli/Fury/shared/game_demolition")
local Draw=require("../work/cli/Fury/localview/Draw")
local Wreck=require("../work/cli/Fury/localview/Wreck")
local Layout=require("../work/cli/Fury/shared/games_fury_src_controls")
local atlas=require("../work/local/Library")
local d=Draw.new(atlas,{actors=32,loot=20,popups=28,effects=32})
local wreck=Wreck.new(require("../work/local/Pony"),require("../work/local/Resources"))
local function cueCount(text)
    local n=0
    for i=1,d.n.text do if d.data.text[i].value==text then n+=1 end end
    return n
end
local function ponyCount()
    local n=0
    for i=1,d.n.art do
        local art=d.data.art[i]
        if art.value=="sprites/torso" or art.value=="~sprites/torso" then n+=1 end
        assert(atlas.index[art.value] and J.finite(art.x) and J.finite(art.y),art.value)
    end
    return n
end
local function contact(z,key)
    for i=1,d.n.art do
        local art=d.data.art[i]
        if art.z==z then
            local a=math.rad(art.turn)
            local px=art.x-math.sin(a)*art.h*0.5
            local py=art.y+math.cos(a)*art.h*0.5
            local shoe=wreck.vault.shoes[key]
            assert(math.abs(px-wreck.x-wreck.k*shoe.x)<0.001)
            assert(math.abs(py-wreck.y-wreck.k*shoe.y)<0.001)
            return
        end
    end
    error("missing strike "..key)
end
local function solo(stop,w,h)
    local layout=Layout.furyControls({width=w,height=h,safe={top=0,left=0,right=0,bottom=0}},"mobile",true)
    local floor=if layout.portrait then layout.play*0.85 else math.min(layout.play*0.78,layout.pads.L.y-24)
    local s=sim.create({seed=711},J.new(0))
    local round=Demo.demolitionAt(stop)
    s.stop,s.phase,s.demolition=stop,"demolition",round
    round.damage=Demo.demolitionSeam(round)-2
    local from=Demo.demolitionSide(round)
    wreck:reset()
    local function pose()
        d:begin(w,h)
        wreck:draw(d,s,s.time,layout,floor,nil,{})
        assert(ponyCount()==1,"one Buttercup must vault between panels")
        assert(d.over==0 and not d:find("P") and not d:find("S"))
        assert(d:find("L") and d:find("R"))
    end
    local primer=J.args("L","R")
    local preview=J.new(0)
    for elapsed=0,Demo.DEMOLITION_GO-1 do
        if elapsed==0 or elapsed==66 or elapsed==186 or elapsed==306 then
            pose()
            local cue=if elapsed==0 then "DEMOLITION" else tostring((426-elapsed)/120)
            assert(cueCount(cue)==1 and cueCount("DOUBLE")==0,cue)
        end
        if elapsed==Demo.DEMOLITION_GO-1 then break end
        J.resize(preview,0)
        sim.step(s,primer,preview)
        assert(round.ticks==0 and round.damage==Demo.demolitionSeam(round)-2)
    end
    local events=J.new(0)
    local none=J.new(0)
    for age=0,71 do
        local input=none
        if age==0 then input=J.args(if Demo.exposedSide(round)==1 then "R" else "L")
        elseif age==27 then input=J.args("L","R") end
        J.resize(events,0)
        sim.step(s,input,events)
        for _,ev in J.iter(events) do
            if ev.type=="kick" then
                assert(ev.demolition and ev.grade=="perfect")
                wreck:hit(s,ev)
            end
        end
        if age==0 or age==27 or age==54 or age>=70 then
            pose()
            assert(cueCount("GO!")== (if age<60 then 1 else 0))
            assert(round.jumpedAt==1 and round.ticks==age+1)
            assert(cueCount("DOUBLE")== (if age<71 then 2 else 1))
            if age==0 then assert(wreck.vault.side==from and wreck.vault.rise==0)
            elseif age==27 then
                assert(wreck.vault.rise>0.9999 and math.abs(wreck.vault.x)<0.001)
                assert(round.damage==Demo.demolitionSeam(round)+4)
                assert(wreck.actor.act and not string.find(wreck.actor.act,"scissors"))
                contact(30,-1)
                contact(33,1)
                if stop==15 then
                    local wheel=wreck.shell.flights[1].piece
                    assert(math.abs(wheel.x+122.4)<0.001 and wheel.y< -75 and wheel.rotation< -2.6)
                end
            elseif age==54 then assert(wreck.vault.side==-from and wreck.vault.rise==0) end
        end
    end
end
for stop=15,135,15 do
    solo(stop,320,568)
    solo(stop,844,390)
end
print("Solo vault across all props, paired contact at the apex, rolling tread, landing cue boundary and reassembly")

local finish=require("../work/cli/Fury/shared/games_fury_src_ui_fury-stats").finishTime
local Deck=require("../work/cli/Fury/localview/Deck")
assert(finish(0)=="0:00.000" and finish(1)=="0:00.008" and finish(119)=="0:00.992")
assert(finish(120)=="0:01.000" and finish(7199)=="0:59.992")
assert(finish(432000)=="1:00:00.000" and finish(10368001)=="24:00:00.008")
local function word(value)
    for i=1,d.n.text do
        local row=d.data.text[i]
        if row.value==value then return row end
    end
    error("missing time "..value)
end
local function receipt(w,h,partial)
    local state=sim.create({seed=4,perks=J.args("cod")},J.new(0))
    state.stop,state.phase,state.since=32,"clear",state.time-10
    state.watch.live={runTicks=10368001,levelTicks=3635,partial=partial}
    sim.step(state,J.new(0),J.new(0))
    assert(state.phase=="pick")
    local match={match={state=state},debut=true,opening=5,book=require("../work/Showbook")}
    d:begin(w,h)
    Deck.pick(match,d)
    local left,right=word("0:30.292"),word("24:00:00.008")
    local level=word("Level")
    local run=word(if partial then "Run since update" else "Run")
    assert(level.x==left.x and run.x==right.x and left.x+left.w/2<right.x-right.w/2)
    local header=d:find("details")
    local note=word("Cold Knuckle Sandwich MK2 rides free.")
    assert(left.y+left.h/2<note.y-note.h/2 and right.y==left.y)
    assert(header.b<level.y-level.h/2 and level.y==run.y)
    assert(left.h>=14 and right.h>=14 and run.h>=11)
    assert(note.y+note.h/2<d:find("pick0").y and d.over==0)
end
for _,size in ipairs({{320,240},{320,568},{568,320},{844,390},{768,1024},{1440,900}}) do
    receipt(size[1],size[2],false)
    receipt(size[1],size[2],true)
end
print("Exact milliseconds and full or partial splits fit below the new move and above free crew and cards")

local Attempt=require("../work/cli/Fury/bank/Attempt")
local function freeOpening()
    local fresh=Save.fresh()
    local plan=Boot.planRun({freeLevel=1},fresh,714)
    local ticket={rules=sim.rules,plan=plan}
    local s=Attempt.open(ticket,fresh)
    assert(not s.tutorial and s.seed==plan.seed)
    local idle,out=J.new(0),J.new(0)
    local function untilStep(game,target)
        for _=1,target do
            J.resize(out,0)
            sim.step(game,idle,out)
        end
    end
    untilStep(s,144)
    local chart=graph.key(s.chart)
    local stage=require("../work/cli/Fury/localview/Stage").new(require("../work/local/Pony"),require("../work/local/Resources"))
    local view={width=320,height=568,safe={top=0,left=0,right=0,bottom=0}}
    local layout=Layout.furyControls(view,"mobile",false)
    local function paint(game,hits)
        local preview=table.clone(game)
        preview.tally=table.clone(preview.tally)
        preview.tally.hits=hits
        d:begin(view.width,view.height)
        stage:draw(d,preview,preview.time,layout)
        assert(d.over==0)
        return cueCount("HOOF LEFT    YEET RIGHT")
    end
    assert(paint(s,0)==0 and paint(s,1)==0)
    assert(paint(s,2)==0 and cueCount("5 HITS = SPECIAL")==1)
    assert(s.phase=="wave" and s.chart.length>2)
    for _,note in J.iter(s.chart) do assert(not note.wait) end
    local cleared=Save.fresh()
    cleared.tutorialDone=true
    local regular=Attempt.open(ticket,cleared)
    untilStep(regular,144)
    assert(not regular.tutorial and chart==graph.key(regular.chart))
    assert(paint(regular,0)==0)
    untilStep(s,968-144)
    assert(s.phase=="dead" and s.step==968)
    local run={state=s,save=fresh,ticket=ticket}
    for _,event in J.iter(out) do Attempt.settle(run,event) end
    assert(run.save==fresh and run.save.runs==0 and J.nilish(run.save.run))
    local again=Attempt.open(ticket,run.save,s)
    assert(again.goTick==504 and again.seed==plan.seed)
    untilStep(again,504)
    assert(again.phase=="wave" and again.chart.length==regular.chart.length)
    for i,note in J.iter(again.chart) do
        local first=regular.chart[i]
        assert(note.actor==first.actor and note.side==first.side and not note.wait)
        assert(math.round((note.at-first.at)*sim.hz)==360)
    end
    untilStep(again,968-144)
    assert(again.phase=="dead" and again.step==1328)
    local tour=Boot.planRun("fresh",run.save,715)
    local intro=sim.create(Boot.optionsFor(tour,run.save,11),out)
    untilStep(intro,144)
    local waiting=0
    for _,note in J.iter(intro.chart) do if note.wait then waiting+=1 end end
    assert(waiting==4 and intro.tutorial==true)
end
freeOpening()
print("First Free Play and veteran play one moving chart, Again pays 360 extra ticks, fresh tour teaches four waits")
