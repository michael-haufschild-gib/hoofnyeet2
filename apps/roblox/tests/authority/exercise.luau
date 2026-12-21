local J=require("../work/cli/Fury/shared/js")
local Native=require("../work/cli/Fury/shared/Native")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local Attempt=require("../work/cli/Fury/bank/Attempt")
local Codec=require("../work/cli/Fury/bank/Codec")
local Stage=require("../work/cli/Fury/localview/Stage")
local Deck=require("../work/cli/Fury/localview/Deck")
local Draw=require("../work/cli/Fury/localview/Draw")
local Gallery=require("../work/cli/Fury/kiln/Gallery")
local controls=require("../work/cli/Fury/shared/games_fury_src_controls")
local lib=require("../work/local/Library")
local cases=require("../work/exercises")
local book=require("../work/cli/Fury/shared/game_footwork").FOOTWORK
local reach=require("../work/cli/Fury/shared/games_fury_src_ui_moves_rehearsal").moveTargets
for _,figure in J.iter(book) do
    local goal=assert(cases.targets[figure.code])
    local actual=reach(figure)
    assert(actual.label==goal.label and actual.spoken==goal.spoken,figure.code)
end
print("Practice reach and spoken strike order",book.length)
local pony=require("../work/local/Pony")
local samples=require("../work/local/Resources")
local acts=require("../work/performances")
local registry=require("../work/Showbook")
cases.pools.show=registry.peak
local d=Draw.new(lib,cases.pools)
local seen={}
local frames,settlements,ticks=0,0,0
local sizes={{320,568},{390,844},{768,1024},{844,390},{1440,900}}
local powerAvailable=require("../work/cli/Fury/shared/game_types_footwork").powerAvailable
local plots={}
for i,size in ipairs(sizes) do
    local view={width=size[1],height=size[2],safe={top=0,left=0,right=0,bottom=0}}
    plots[i]={[false]=controls.furyControls(view,"mobile",false),[true]=controls.furyControls(view,"mobile",true)}
end
local function draw(app,stage,book)
    local s=app.match.state
    app.screen=if s.phase=="pick" then "pick" else "arena"
    book:plan(app)
    frames+=1
    local which=1+frames%#sizes
    d:begin(sizes[which][1],sizes[which][2])
    local power=powerAvailable(s.stop) or s.phase=="demolition"
    stage:draw(d,s,s.time,plots[which][power])
    if not power then assert(not d:find("P")) end
    if s.phase=="pick" then
        d.buttons=0
        Deck.pick(app,d)
        assert(d:find("pick0"))
    end
    assert(d.over==0,"pool overflow "..s.step.." "..s.phase)
    for i=1,d.n.art do
        local c=d.data.art[i]
        local id=c.value
        local cell=lib.index[id]
        assert(cell,id)
        if book.wanted[cell[1]]==nil then
            error("unbooked "..id.." "..cell[1].." level "..(s.stop+1).." "..s.phase.." T"..s.step)
        end
        assert(J.finite(c.x) and J.finite(c.y) and J.finite(c.turn))
    end
    for i=1,d.n.text do
        local value=d.data.text[i].value
        assert(type(value)=="string" and utf8.len(value),tostring(value))
    end
end
local function replay(file)
    local stage=Stage.new(pony,samples,cases.pools,acts)
    local book=Gallery.new(lib,nil)
    local out=J.new(0)
    local taps=J.new(0)
    local run={save=file.initial,state=sim.create(file.opening,out),
        ticket={plan={free=file.free}}}
    local app={match=run,book=registry,stage=stage}
    local edge=0
    local paid=0
    for tick=0,file.endTick do
        if tick>0 then
            J.resize(taps,0)
            while edge<file.inputs.length and file.inputs[edge][0]==tick do
                J.push(taps,file.inputs[edge][1])
                edge+=1
            end
            J.resize(out,0)
            sim.step(run.state,taps,out)
            ticks+=1
        end
        for _,event in J.iter(out) do
            seen[event.type]=true
            local witness=Attempt.settle(run,event)
            if witness then
                local expected=file.rows[paid]
                assert(expected and expected.tick==tick,"missing JS settlement "..file.name.." T"..tick)
                assert(Native.key(expected.save)==Native.key(run.save),"wrong save "..file.name.." T"..tick)
                assert(witness==Codec.witness(Codec.unpack(Codec.pack(run.save))))
                paid+=1
                settlements+=1
            end
            stage:event(run.state,event,run.save)
        end
        if tick%4==0 or out.length>0 or tick==file.endTick then draw(app,stage,book) end
    end
    assert(edge==file.inputs.length and file.rows.length==paid)
    assert(run.state.tally.score==file.score,file.name)
    print("Native clip",file.name,file.endTick,paid)
end
for _,file in J.iter(cases.scripts) do replay(file) end
for _,id in J.iter(cases.events) do assert(seen[id],id) end
assert(ticks==cases.ticks)
print("Native stage",cases.scripts.length,ticks,frames,settlements,cases.events.length)
print("Observed display maxima",d.high.art,d.high.box,d.high.text)
