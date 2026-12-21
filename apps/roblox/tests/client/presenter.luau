local root=require("../work/cli/Fury/localview/Stage")
local Draw=require("../work/cli/Fury/localview/Draw")
local J=require("../work/cli/Fury/shared/js")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local input=require("../work/cli/Fury/shared/games_fury_src_controls")
local powerAvailable=require("../work/cli/Fury/shared/game_types_footwork").powerAvailable
local Demo=require("../work/cli/Fury/shared/game_demolition")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local skins=require("../work/local/Library")
local Pony=require("../work/local/Pony")
local clips=require("../work/local/Resources")
local screen=Draw.new(skins,{actors=32,loot=20,popups=28,effects=32})
local stage=root.new(Pony,clips,nil)
local function frame(s,w,h)
    local v={width=w,height=h,safe={top=0,left=0,right=0,bottom=0}}
    local layout=input.furyControls(v,"mobile",powerAvailable(s.stop) or s.phase=="demolition")
    screen:prepareTreads(s)
    screen:begin(w,h)
    stage:draw(screen,s,s.time,layout)
    assert(screen.over==0,"pool overflow")
    for _,kind in ipairs({"box","text","art","tread"}) do
        for i=1,screen.n[kind] do
            local c=screen.data[kind][i]
            assert(c.w>=0 and c.h>=0 and J.finite(c.x) and J.finite(c.y),kind)
            if kind=="art" then assert(skins.index[c.value],c.value) end
        end
    end
    return layout
end
local state=sim.create({seed=777},J.new(0))
for _,size in ipairs({{320,568},{390,844},{768,1024},{844,390},{1440,900}}) do
    for _,stop in ipairs({0,18,19}) do
        state.stop=stop
        local layout=frame(state,size[1],size[2])
        for _,button in ipairs({"L","P","S","R"}) do
            local b=layout.pads[button]
            if button=="P" and stop<19 then assert(not screen:find("P"))
            else assert(screen:hit(b.x+b.w/2,b.y+b.h/2)==button) end
        end
    end
end
assert(screen.caps.text==99 and screen.caps.tread==0 and #screen.data.tread==0)
local chart={seed=11,route=state.route}
for _,n in ipairs({0,14,15,24,35,36,64,119,205}) do
    local opening=sim.create({seed=11,resume={seed=11,stop=n,perks=J.new(0),tries=0,tally=state.tally}},J.new(0))
    frame(opening,390,844)
end
for _,number in ipairs({15,30,45,60,75,90,105,120,135}) do
    state.stop=number
    state.phase="demolition"
    local demo=Demo.demolitionAt(number)
    state.demolition=demo
    for _,damage in ipairs({0,Demo.demolitionSeam(demo),Demo.demolitionDamage(demo)}) do
        demo.damage=damage
        for _,size in ipairs({{320,568},{844,390},{1440,900}}) do
            local layout=frame(state,size[1],size[2])
            local sides=input.demolitionPads(layout)
            for _,button in ipairs({"L","R"}) do
                local b=sides[button]
                assert(screen:hit(b.x+b.w/2,b.y+b.h/2)==button)
            end
            assert(not screen:find("P") and not screen:find("S"))
        end
    end
end
print("Native draw and hit tests",screen.high.art,screen.high.box,screen.high.text)

local function fanContact(paid)
    local enlist=require("../work/cli/Fury/shared/game_combat_scripts").enlist
    local contact=require("../work/cli/Fury/shared/game_combat_contact")
    local s=sim.create({seed=611},J.new(0))
    s.phase,s.stop,s.step,s.time="wave",100,240,2
    s.pony.hearts,s.pony.maxHearts=3,3
    if paid then s.tally.recent=J.args("LLRR.LL") end
    enlist(s,{
        at=1.6,side=1,kind="grunt",actor="sheep",v=200,hp=1,flips=0,ammo=0,
        cloak=false,wait=false,size=1,path={type="march"},next=0,owner=0,crossed=false,
        count=0,hard=true,riders=6,
    })
    stage=root.new(Pony,clips,nil)
    for i=1,28 do stage.impact:note(s.step,"+"..i,175,100,0xffc742) end
    stage.impact:spray(s.step,0,80,-1,32,0xff826a)
    contact.stepContacts(s)
    local hit=nil
    for _,ev in J.iter(s.events) do if ev.type=="hurt" then hit=ev end end
    assert(hit and (hit.fan==true)==paid and hit.hearts==(if paid then 2 else 1))
    stage:event(s,hit)
    return s
end

local function crowded(s,w,h,age,expected)
    s.step=240+age
    s.time=s.step/120
    frame(s,w,h)
    local row,notes,top=nil,0,nil
    for i=1,screen.n.text do
        local text=screen.data.text[i]
        if text.value=="FAN SAVE" then assert(not row) row=text end
        if text.z==53 then notes+=1 end
    end
    if age==0 then assert(notes==28,"replaced a score note") end
    assert((row~=nil)==expected,"wrong fan receipt at "..w.." x "..h.." +"..age)
    if not row then return end
    assert(row.x-row.w/2>=0 and row.x+row.w/2<=w and row.h>=15 and row.y-row.h/2>42)
    for i=1,screen.n.art do
        local body=screen.data.art[i]
        if string.find(body.value,"faces/") or string.find(body.value,"sprites/head") then
            local angle=math.rad(body.turn)
            local extent=math.abs(body.w*math.sin(angle))+math.abs(body.h*math.cos(angle))
            top=body.y-extent/2
        end
    end
    assert(top and row.y+row.h/2<top,"covered face at "..w.." x "..h.." +"..age)
end
local protected=fanContact(true)
for _,size in ipairs({{320,568},{568,320},{480,270},{390,844},{844,390},{1440,900}}) do
    for _,age in ipairs({0,18,44,70,90,119,120}) do
        crowded(protected,size[1],size[2],age,age<120)
    end
end
crowded(fanContact(false),320,568,0,false)
print("Crowd receipt stayed above the stagger through full popup pools on six screens")

local function loadedFrame(hurt)
    local enlist=require("../work/cli/Fury/shared/game_combat_scripts").enlist
    local s=sim.create({seed=611},J.new(0))
    s.phase,s.stop,s.step,s.time="wave",100,240,2
    s.pony.hearts,s.pony.maxHearts=3,3
    stage=root.new(Pony,clips,nil)
    for i=1,screen.pools.actors do
        enlist(s,{
            at=2.02+i/70,side=if i%2==0 then -1 else 1,kind="grunt",actor="sheep",v=200,hp=1,flips=0,
            ammo=0,cloak=true,wait=false,size=1,path={type="march"},next=0,owner=0,crossed=false,
            count=0,hard=true,riders=6,
        })
    end
    s.tally.hits=1
    if hurt then stage.last=s.step end
    for i=1,screen.pools.popups do stage.impact:note(s.step,"+"..i,175,100,0xffc742) end
    stage.impact:spray(s.step,0,80,-1,screen.pools.effects,0xff826a)
    for _,size in ipairs({{320,568},{568,320},{1440,900}}) do
        frame(s,size[1],size[2])
        local chips,rim=0,0
        for i=1,screen.n.box do
            local mark=screen.data.box[i]
            if mark.z==47 then chips+=1 end
            if mark.color==0xbd1828 then rim+=1 end
        end
        assert(screen.caps.box==108)
        if hurt then
            assert(rim==12 and chips>=25 and screen.n.box==108)
        else
            assert(rim==0 and chips==32 and screen.n.box<108)
        end
        local notes=0
        for i=1,screen.n.text do
            local t=screen.data.text[i]
            assert(t.color~=0xff372a and t.value~="V","body warning spent a text slot")
            if t.z==53 then notes+=1 end
        end
        assert(notes==screen.pools.popups and screen.n.tread==2*screen.pools.actors)
        assert(screen.caps.text==99 and screen.n.text<=screen.caps.text)
        for _,key in ipairs({"L","P","S","R","pause"}) do assert(screen:find(key)) end
    end
end
loadedFrame(false)
loadedFrame(true)
local occupied=screen.data.tread[1]
assert(not screen:prepareTreads({stop=109}) and screen.data.tread[1]==occupied)
assert(screen:prepareTreads(nil) and #screen.data.tread==0 and screen.caps.tread==0)
assert(not screen:prepareTreads({stop=79}) and #screen.data.tread==0)
assert(screen:prepareTreads({stop=84}) and screen.data.tread[1]~=occupied)
print("All active stacks, popup slots, chips and controls",screen.high.text,screen.high.box,screen.high.tread)

local function chargeLabels()
    stage=root.new(Pony,clips,nil)
    local function caption(s,expected,w,h)
        frame(s,w,h)
        local zone=screen:find("S")
        assert(zone)
        local seen=0
        for i=1,screen.n.text do
            local line=screen.data.text[i]
            if line.value==expected then
                seen+=1
                assert(line.x-line.w/2>=zone.x and line.x+line.w/2<=zone.r)
                assert(screen:hit(line.x,line.y)=="S")
            end
        end
        assert(seen==1,"SPECIAL at L"..(s.stop+1).." expected "..expected)
    end
    local assist=require("../work/cli/Fury/shared/game_combat_charge")
    local costs={{1,5},{9,5},{10,10},{19,10},{20,15},{30,20},{40,25},{50,30},{100,40},{200,50},{259,50}}
    for _,row in ipairs(costs) do
        local level,cost=row[1],row[2]
        local resume=sim.create({seed=11},J.new(0)).checkpoint
        resume.stop=level-1
        local s=sim.create({seed=11,resume=resume},J.new(0))
        for _=1,360 do if s.phase~="intro" then break end sim.step(s,J.new(0),J.new(0)) end
        assert(s.phase=="wave")
        s.tally.hits=cost-1
        caption(s,(cost-1).." / "..cost,320,568)
        caption(s,(cost-1).." / "..cost,568,320)
        s.tally.hits=cost
        assert(assist.specialReady(s),"full bank waiting at L"..level)
        caption(s,string.upper(assist.nextSpecial(s)),320,568)
    end
end
chargeLabels()
print("SPECIAL below and at each price across both control layouts")

local function checkGrin(count,price,pressed)
    local socket,partial={},nil
    local zone=screen:find("S")
    local boundary=zone.b
    for i=1,screen.n.text do
        local t=screen.data.text[i]
        if t.value=="SPECIAL" then boundary=math.min(boundary,t.y-t.h/2) end
    end
    assert(boundary<zone.b)
    for i=1,screen.n.box do
        local block=screen.data.box[i]
        if screen:hit(block.x,block.y)~="S" then continue end
        if block.z==86 then table.insert(socket,block) end
        if block.z==87 then assert(not partial) partial=block end
    end
    assert(#socket==5,"five teeth belong inside SPECIAL, got "..#socket)
    local part=price/5
    local filled=math.floor(count/part)
    local fraction=(count%part)/part
    local ink=if pressed or count==price then screen.ink else screen.cream
    local edge=zone.x
    for i,tooth in ipairs(socket) do
        local r=math.abs(math.rad(tooth.turn))
        local half=(tooth.w*math.cos(r)+tooth.h*math.sin(r))/2
        local rise=(tooth.h*math.cos(r)+tooth.w*math.sin(r))/2
        assert(tooth.x-half>edge and tooth.x+half<zone.r,"crowded sockets")
        assert(tooth.y-rise>zone.y+2 and tooth.y+rise<boundary,"clipped grin")
        assert(tooth.w>=part and tooth.h>=5,"one kick should move at least one pixel")
        assert((tooth.color==ink)==(i<=filled),"wrong number of full teeth")
        edge=tooth.x+half
    end
    if fraction==0 then assert(not partial) return end
    local tooth=socket[filled+1]
    assert(partial and partial.color==ink and partial.turn==tooth.turn)
    assert(math.abs(partial.w/tooth.w-fraction)<1e-8 and partial.h==tooth.h)
    local turn=math.rad(tooth.turn)
    local rest=(tooth.w-partial.w)/2
    assert(math.abs(partial.x-tooth.x+math.cos(turn)*rest)<1e-8)
    assert(math.abs(partial.y-tooth.y+math.sin(turn)*rest)<1e-8)
end
local function checkTeeth()
    local cases=0
    for _,tier in ipairs({{1,5},{10,10},{20,15},{30,20},{40,25},{50,30},{100,40},{200,50}}) do
        local price=tier[2]
        local resume=sim.create({seed=11},J.new(0)).checkpoint
        resume.stop=tier[1]-1
        local s=sim.create({seed=11,resume=resume},J.new(0))
        for _=1,360 do if s.phase~="intro" then break end sim.step(s,J.new(0),J.new(0)) end
        assert(s.phase=="wave")
        for _,size in ipairs({{320,480},{390,844},{480,270},{568,320},{768,1024},{1024,768},{1440,900}}) do
            for count=0,price do
                s.tally.hits=count
                stage.held.S=count%2==1
                frame(s,size[1],size[2])
                checkGrin(count,price,stage.held.S)
                cases+=1
            end
        end
    end
    assert(cases==1421)
    print("Five teeth, left-to-right partial fill, held pads and unobstructed labels",cases)
end
checkTeeth()

local function prize(seed,owned,bribe)
    local Deck=require("../work/cli/Fury/localview/Deck")
    local s=sim.create({seed=seed,perks=if owned then J.args("fridge") else J.new(0)},J.new(0))
    s.stop,s.phase,s.since,s.tally.coins=8,"clear",s.time-10,12
    sim.step(s,J.new(0),J.new(0))
    assert(s.phase=="pick" and J.indexOf(s.offer,"fridge")>=0)
    local app={match={state=s}}
    local function line(text)
        for i=1,screen.n.text do
            local t=screen.data.text[i]
            if t.value==text then
                assert(t.x-t.w/2>=0 and t.x+t.w/2<=screen.w)
                assert(t.y-t.h/2>=0 and t.y+t.h/2<=screen.h)
                return t
            end
        end
        error("missing crew ticket "..text)
    end
    local free=if owned then "Falling Fridge MK2 rides free." else "Falling Fridge rides free."
    local title=if owned then "Falling Fridge MK3" else "Falling Fridge MK2"
    local reload=if owned then "Recharge 40 → 36 beats" else "Recharge 44 → 40 beats"
    local index=J.indexOf(s.offer,"fridge")
    for _,size in ipairs({{320,480},{568,320},{768,1024},{1440,900}}) do
        screen:begin(size[1],size[2])
        Deck.pick(app,screen)
        assert(screen.over==0 and s.perks.length==(if owned then 1 else 0))
        local header=line(free)
        assert(header.y+header.h/2<screen:find("pick0").y)
        for _,word in ipairs({title,reload}) do
            local label=line(word)
            assert(screen:hit(label.x,label.y)=="pick"..index)
        end
    end
    if bribe then
        sim.step(s,J.args("X"),J.new(0))
        assert(s.offer[0]=="beater" and s.tally.coins==2)
        screen:begin(320,568)
        Deck.pick(app,screen)
        line(free)
        line("Egg Beater")
        index=0
    end
    sim.step(s,J.args({pick=index}),J.new(0))
    assert(s.phase=="travel")
    s.since=s.time-10
    sim.step(s,J.new(0),J.new(0))
    assert(s.stop==9 and s.gadgets.length==1)
    local level=if bribe then 1 elseif owned then 3 else 2
    assert(s.gadgets[0].level==level and s.perks.length==(if owned then 3 else 2))
end
prize(9,false,false)
prize(12,true,false)
prize(12,false,true)
print("Crew tickets match free arrivals through MK3 and a paid reroll",3)
local function crewAndAward()
    local s=sim.create({seed=4,perks=J.args("cod")},J.new(0))
    s.stop,s.phase,s.since=32,"clear",s.time-10
    sim.step(s,J.new(0),J.new(0))
    local n=require("../work/cli/Fury/shared/game_types_lessons").awardAfter(s)
    assert(n==5 and s.phase=="pick")
    local app={match={state=s},debut=true,opening=n,book=require("../work/Showbook")}
    for _,size in ipairs({{320,240},{320,480},{568,320},{1440,900}}) do
        screen:begin(size[1],size[2])
        require("../work/cli/Fury/localview/Deck").pick(app,screen)
        local free=nil
        for i=1,screen.n.text do
            local text=screen.data.text[i]
            if text.value=="Cold Knuckle Sandwich MK2 rides free." then free=text end
        end
        assert(free and free.w>=280 and free.h>=13,"joint ticket needs a full line")
        assert(free.y-free.h/2>screen:find("details").b and free.y+free.h/2<screen:find("pick0").y)
    end
end
crewAndAward()
