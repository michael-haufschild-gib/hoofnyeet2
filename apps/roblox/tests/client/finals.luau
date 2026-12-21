local J=require("../work/cli/Fury/shared/js")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local Draw=require("../work/cli/Fury/localview/Draw")
local Pony=require("../work/cli/Fury/localview/Pony")
local Screens=require("../work/cli/Fury/localview/Screens")
local rig=require("../work/local/Pony")
local poses=require("../work/local/Resources")
local s=sim.create({seed=11},J.new(0))
local d=Draw.new(nil,{actors=32,loot=20,popups=28,effects=32})
local m={state=s,ticket={plan={free=true}},deadAt=0}
local menu={match=m,hero=Pony.new(rig,poses),earned=1,since=0}
local function word(expected)
    for i=1,d.n.text do
        local c=d.data.text[i]
        if c.value==expected then return c end
    end
    error("missing "..expected.." on "..menu.screen)
end
local function separated(a,b)
    return math.abs(a.x-b.x)>(a.w+b.w)/2 or math.abs(a.y-b.y)>(a.h+b.h)/2
end
local function bounds(art)
    local turn=math.rad(art.turn)
    local u,v=math.abs(math.cos(turn)),math.abs(math.sin(turn))
    return {x=art.x,y=art.y,w=u*art.w+v*art.h,h=u*art.h+v*art.w}
end
local function frame(w,h,partial,when)
    d:begin(w,h)
    Screens.draw(menu,d,when)
    local level=word("Level")
    local run=word(if partial then "Run since update" else "Run")
    local small=word("0:30.292")
    local large=word("24:00:00.008")
    assert(level.x==small.x and run.x==large.x and large.y==small.y)
    assert(small.h>=14 and level.h>=11 and small.w>=88)
    local button=d:find(if menu.screen=="pause" then "resume" else "restart")
    assert(button.y>large.y+large.h/2 and d.over==0)
    for _,part in ipairs({level,run,small,large}) do
        assert(part.x>=part.w/2 and part.x+part.w/2<w and part.y>=part.h/2)
        for i=1,d.n.text do
            local text=d.data.text[i]
            assert(text==part or separated(part,text),part.value.." touched "..text.value)
        end
    end
    for t=1,d.n.text do
        local part=d.data.text[t]
        for i=1,d.n.art do
            local image=d.data.art[i]
            assert(separated(part,bounds(image)),part.value.." touched "..image.value.." on "..menu.screen.." "..w.."x"..h)
        end
    end
end
local frames=0
for _,size in ipairs({{320,240},{320,568},{568,320},{844,390},{768,1024},{1440,900}}) do
    for _,partial in ipairs({false,true}) do
        local clock={runTicks=10368001,levelTicks=3635,partial=partial}
        for _,page in ipairs({"pause","loss"}) do
            local paused=page=="pause"
            menu.screen=page
            m.ticket.plan.free=paused or not partial
            if paused then
                s.phase="boss"
                s.watch={live=clock}
            else
                s.phase="dead"
                s.watch={}
                s.checkpoint.clock=clock
            end
            for _,message in ipairs({false,true}) do
                menu.advice=if message and paused then "Fan eats half a heavy hit." else nil
                menu.detail=if menu.advice then "Try Fresh #03 next." else nil
                m.broken=message and not paused
                for _,when in ipairs({0,0.125,0.5,0.9,1.6,3.2}) do
                    frame(size[1],size[2],partial,when)
                    frames+=1
                end
            end
        end
    end
end
print("Free Play pause and loss show exact long or partial times clear of controls, advice and the moving pony",frames)
