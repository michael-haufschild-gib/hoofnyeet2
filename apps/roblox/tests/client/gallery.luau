local Gallery=require("../work/cli/Fury/kiln/Gallery")
local Warehouse=require("../work/cli/Server/Warehouse")
local lib=require("../work/local/Library")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local J=require("../work/cli/Fury/shared/js")
local active={}
local failures=0
local serial=0
local function allocate(parts,w,h)
    if failures>0 then failures-=1 error("local memory pressure") end
    assert(#parts>0 and w>0 and h>0)
    serial+=1
    local number=serial
    active[number]=true
    return {value=number,free=function() assert(active[number]) active[number]=nil end}
end
local store=Warehouse.new(lib)
local shelf=Gallery.new(lib,allocate)
local book=require("../work/Showbook")
local app={screen="title",library=lib,book=book}
local now=0
local function request(name,number)
    assert(store:open(name,number,now),"high-refresh page request dropped "..name)
end
local function chunk(page,token,index)
    assert(shelf:accept(page,token,index,buffer.create(9),now))
end
local function frame()
    now+=1/240
    shelf:plan(app)
    shelf:step(now,request)
    store:step(chunk)
end
local function done()
    for _=1,600 do
        frame()
        local complete=true
        for id in pairs(shelf.wanted) do
            if not shelf.images[id] then complete=false end
        end
        if complete and not store.opened and not shelf.pending and shelf:ready() then return end
    end
    error("gallery stalled")
end
assert(not store:open("../Fury",3,0))
assert(not store:open("actors1",0/0,0))
assert(not shelf:accept("actors1",2,1,buffer.create(10),0))
done()
assert(shelf.images.title1 and shelf.images.stages1 and shelf.images.pony1 and not shelf.images.actors1)
local initial=serial
app.screen="practice"
app.studio={figure={code="LLRR.LL"}}
done()
assert(shelf.images.moves1 and not shelf.images.moves10)
app.studio=nil
app.pending={plan={resume=J.null}}
app.screen="loading"
done()
assert(not shelf.images.title1 and shelf.images.stages1 and shelf.images.actors1)
assert(not shelf.images.stages2 and not shelf.images.scrap1)
assert(not shelf.images.moves1 and not shelf.images.moves10)
local first=serial
app.pending=nil
app.screen="arena"
local s=sim.create({seed=11},J.new(0))
app.match={state=s}
done()
local amount=serial
app.match={state=sim.create({seed=11},J.new(0))}
done()
assert(amount==serial,"Again reloaded art")
app.match.state.stop=14
app.match.state.phase="boss"
done()
assert(shelf.images.scrap1 and not shelf.images.scrap2)
app.match.state.stop=15
app.match.state.phase="demolition"
done()
assert(shelf.images.scrap1)
app.match.state.phase="intro"
done()
assert(not shelf.images.scrap1)
local printed=require("../work/cli/Fury/shared/game_footwork").FOOTWORK
for i,move in J.iter(printed) do assert(book.order[i+1]==move.code) end
app.match.state.stop=18
done()
assert(not shelf.images.moves1 and shelf.earned==0)
app.match.state.phase="clear"
done()
assert(shelf.images.moves1 and shelf.images.moves12 and not shelf.images.moves10 and shelf.earned==1)
app.match.state.stop=19
app.match.state.phase="wave"
done()
assert(shelf.earned==1 and not shelf.images.moves10)
app.match.state.stop=195
app.match.state.seed=11
done()
assert(shelf.earned==49)
app.match.state.seed=12
done()
assert(shelf.earned==50)
app.match=nil
app.pending={plan={resume={stop=199,seed=11}}}
app.screen="loading"
done()
for _,id in ipairs(book.pages) do
    assert(shelf.wanted[id],"arena can start before earned props "..id)
end
local required=assert(shelf.images.moves10)
shelf.images.moves10=nil
assert(not shelf:ready())
shelf.errors.moves10="unavailable"
assert(shelf:blocked()=="moves10")
shelf:retry()
shelf.images.moves10=required
assert(shelf:ready())
app.pending={plan={resume={stop=25,seed=11}}}
app.screen="loading"
failures=1
shelf:plan(app)
for _=1,300 do
    frame()
    if shelf:blocked() then break end
end
assert(shelf:blocked() and not shelf:ready())
shelf:retry()
done()
assert(not shelf:blocked())
local venue=require("../work/cli/Fury/shared/game_content_venues").venueAt
local function cold(raw,pending)
    local Codec=require("../work/cli/Fury/bank/Codec")
    local Replay=require("../work/cli/Server/Replay")
    local App=require("../work/cli/Fury/kiln/App")
    local profile=Codec.upgrade(18,Codec.pack(raw))
    profile.run.pending=pending
    profile.demolition=J.args({target="trabant",lap=0,ticks=1032,rules=sim.rules})
    local pony=require("../work/local/Pony")
    local clips=require("../work/local/Resources")
    app=App.new(lib,pony,clips,{actors=32,loot=20,popups=28,effects=32,show=book.peak},book)
    app:receive("profile",Codec.pack(profile),now)
    app:command("continue",now)
    local ticket=Replay.issue(81,"crossing","continue",profile,23,now,0,lib.release)
    app:receive("ticket",Codec.pack(ticket),now)
    assert(app.screen=="loading" and not app.match)
    done()
    local owed=pending=="demolition"
    local here="w/"..venue(s.route,15).level
    local from="w/"..venue(s.route,14).level
    assert((shelf.images.scrap1~=nil)==owed and not shelf.images.scrap2)
    assert(shelf.wanted[lib.index[here][1]]==true)
    if owed then assert(shelf.wanted[lib.index[from][1]]==true and shelf.wanted.scrap1==true) end
    app:ready(now)
    assert(app.match.state.phase==(if owed then "demolition" else "intro"))
    for _,size in ipairs({{320,568},{568,320},{390,844},{768,1024},{1024,768},{1440,900}}) do
        local d=app:paint(now,size[1],size[2])
        assert(d.data.art[1].value==(if owed then from else here))
        assert(d.over==0 and d:find("L") and d:find("R") and not d:find("P"))
        if owed then
            assert(not d:find("S") and app.stage.best==1032)
            local found=false
            for i=1,d.n.text do
                if string.find(d.data.text[i].value,"PB 8.60 s",1,true) then found=true end
            end
            assert(found)
        else assert(d:find("S")) end
    end
end
for _,row in J.iter(require("../work/migrations").examples) do
    if row.raw.version==18 then
        cold(row.raw.data,"demolition")
        cold(row.raw.data,nil)
    end
end
shelf:destroy()
assert(not next(active))
print("Title, opening progress, Again, travel, bonus sheet retirement, decode retry",initial,first,serial,shelf.peak)
