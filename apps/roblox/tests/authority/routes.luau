local revision=require("../work/revision")
local J=require("../work/cli/Fury/shared/js")
local Native=require("../work/cli/Fury/shared/Native")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local Selection=require("../work/cli/Fury/shared/games_fury_src_ui_selection")
local Replay=require("../work/cli/Server/Replay")
local Attempt=require("../work/cli/Fury/bank/Attempt")
local Codec=require("../work/cli/Fury/bank/Codec")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local input=require("../work/cli/Fury/shared/games_fury_src_input").FURY_INPUT
local source=require("../work/cli/Fury/shared/game_footwork")
assert(input.chords.gapMs==33 and input.chords.sequenceMs==350)
assert(input.chords.gapMs==source.CHORD_MS and input.chords.sequenceMs==source.PRESS_MS)
assert(input.mouse[0]=="L" and input.mouse[1]=="sDown" and input.mouse[2]=="R" and input.mouse.wheel=="P")
assert(input.keys.KeyA=="L" and input.keys.KeyD=="R" and input.keys.KeyW=="sDown" and input.keys.KeyS=="P")
assert(Save.version==revision.saveVersion and sim.rules==revision.rules)
local save=Save.fresh()
local seed=11
local function ticket(mode)
    return Replay.issue(5,"id",mode,save,seed,40,3,"edition")
end
for _,mode in ipairs({"daily","new","continue",{}, {freeLevel="1"},{freeLevel=0},{freeLevel=201},{freeLevel=0/0},{freeLevel=1.1},{freeLevel=1,score=42}}) do
    assert(not pcall(ticket,mode),"invalid mode accepted")
end
save.run=Selection.planRun("stroke",save,90210).resume
local old=Native.key(save)
assert(ticket("continue").plan.seed==90210)
local Gallery=require("../work/cli/Fury/kiln/Gallery")
local Stage=require("../work/cli/Fury/localview/Stage")
local Draw=require("../work/cli/Fury/localview/Draw")
local controls=require("../work/cli/Fury/shared/games_fury_src_controls").furyControls
local starts=require("../work/starts")
local book=require("../work/Showbook")
local lib=require("../work/local/Library")
local shelf=Gallery.new(lib,nil)
local rig=require("../work/local/Pony")
local poses=require("../work/local/Resources")
local draw=Draw.new(lib,{actors=32,loot=20,popups=28,effects=32,show=book.peak})
local idle,out=J.new(0),J.new(0)
local sizes={{320,568,"mobile"},{844,390,"mobile"},{1440,900,"desktop"},{768,1024,"mobile"}}
local posesSeen,stages=0,{}
local function opening(run,level)
    local s=run.state
    local app={screen="arena",match=run,book=book,stage=Stage.new(rig,poses)}
    shelf:plan(app)
    assert(shelf.earned==starts[level].powers,"incorrect book at level "..level)
    for i,code in ipairs(book.order) do
        if i>shelf.earned then break end
        for _,id in ipairs(book.index[code].pages) do
            assert(shelf.wanted[id],"unprepared POWER "..code.." at L"..level)
        end
    end
    local venue=starts[level].venue
    stages[venue]=true
    local stage=assert(lib.index["w/"..venue])
    assert(shelf.wanted[stage[1]])
    for _,id in ipairs(lib.courses[venue]) do assert(shelf.wanted[id]) end
    local function paint()
        for _,shape in ipairs(sizes) do
            local v={width=shape[1],height=shape[2],safe={left=0,right=0,top=0,bottom=0}}
            draw:begin(v.width,v.height)
            app.stage:draw(draw,s,s.time,controls(v,shape[3],level>=20))
            assert(draw.over==0 and (draw:find("P")~=nil)==(level>=20))
            for i=1,draw.n.art do
                local item=draw.data.art[i]
                local slice=assert(lib.index[item.value],item.value)
                assert(shelf.wanted[slice[1]],"unbooked "..item.value.." L"..level)
            end
            posesSeen+=1
        end
    end
    paint()
    for _=1,270 do
        J.resize(out,0)
        sim.step(s,idle,out)
        for _,e in J.iter(out) do
            app.stage:event(s,e,save)
        end
        if s.enemies.length>0 then break end
    end
    assert(s.phase=="wave" and s.enemies.length>0,"no first opponent L"..level)
    paint()
end
for level=1,200 do
    local t=ticket({freeLevel=level})
    local plan=t.plan
    local options=Selection.optionsFor(plan,save)
    assert(plan.free and plan.seed==seed and not plan.replacing)
    assert(Native.key(starts[level].free)==Native.key(plan),"JS opening plan L"..level)
    assert(options.feats.length==0 and options.tutorial==false)
    local run=Replay.new(Codec.unpack(Codec.pack(t)))
    assert(run.state.stop==level-1 and run.state.tally.score==0)
    assert((level==1)==J.nilish(plan.resume))
    opening(run,level)
    assert(not Attempt.park(run))
    assert(Native.key(run.save)==old)
end
local venueCount=0
for _ in pairs(stages) do venueCount+=1 end
for level=1,36 do assert(stages[level],"missing venue "..level) end
assert(venueCount==36 and posesSeen==1600,"unexpected staged coverage "..venueCount.."/"..posesSeen)
print("TS/Luau seeded opening plans, camera and first incoming opponent",#starts,venueCount,posesSeen)
for _,mode in ipairs({"fresh","challenge","stroke"}) do
    local t=ticket(mode)
    local run=Replay.new(t)
    assert(run.state.stop==Selection.startStop(mode))
    assert(not t.plan.free and t.plan.replacing.previous==save.run)
    assert(run.state.tally.score==0 and not Attempt.park(run))
    assert(Native.key(run.save)==old)
end
assert(Native.key(save)==old)
print("Free Play 1..200, fixed-seed plans, fresh, challenge, stroke, Continue and negative admissions")
