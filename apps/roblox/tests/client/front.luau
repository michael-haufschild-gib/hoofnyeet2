local J=require("../work/cli/Fury/shared/js")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local source=require("../work/cli/Fury/shared/games_fury_src_ui_selection")
local App=require("../work/cli/Fury/kiln/App")
local Replay=require("../work/cli/Server/Replay")
local Codec=require("../work/cli/Fury/bank/Codec")
local lib=require("../work/local/Library")
local book=require("../work/Showbook")
local rig=require("../work/local/Pony")
local poses=require("../work/local/Resources")
book.clips=require("../work/performances")
local pools={actors=32,loot=20,popups=28,effects=32,show=book.peak}
local function visit(w,h,device,mode,stop)
    local a=App.new(lib,rig,poses,pools,book)
    local profile=Save.fresh()
    if device~="mobile" then profile.run=source.planRun("stroke",profile,23).resume end
    local before=Codec.witness(profile)
    local t=1
    a:receive("profile",Codec.pack(profile),t)
    local function paint()
        t+=0.015
        local d=a:paint(t,w,h,device)
        assert(d.over==0,"drawing capacity")
        for i=1,d.buttons do
            local r=d.zones[i]
            assert(r.x>=-0.01 and r.r<=w+0.01 and r.y>=-0.01 and r.b<=h+0.01,r.key)
            assert(d:hit((r.x+r.r)/2,(r.y+r.b)/2)==r.key,r.key)
        end
    end
    local function tap(k)
        local zone=assert(a.draw:find(k),"missing button "..k.." in "..a.screen)
        a:contact(44,"Touch",(zone.x+zone.r)/2,(zone.y+zone.b)/2,t)
        a:release(44,t+0.001)
        paint()
    end
    paint()
    assert(a.draw:find("free") and not a.draw:find("daily"))
    for _,button in ipairs({"new","free"}) do tap(button) tap("back") end
    if mode=="free" then
        tap("free")
        tap("first")
        tap("minus")
        assert(a.level==1)
        if stop==199 then tap("last") tap("plus")
        elseif stop>0 then
            for _=1,math.floor(stop/10) do tap("up10") end
            for _=1,stop%10 do tap("plus") end
        end
        assert(a.level==stop+1)
        tap("play")
    elseif mode=="continue" then tap("continue")
    else tap("new") tap(mode) end
    if a.screen=="guide" then tap("go") end
    assert(a.screen=="starting")
    local request
    a:drain(t,function(tag,arg) assert(tag=="start" and not request) request=arg end)
    assert(request)
    local ticket=Replay.issue(5,"id",request,profile,11,t,0,lib.release)
    a:receive("ticket",Codec.pack(ticket),t)
    a:ready(t)
    paint()
    assert(a.screen=="arena" and a.match.state.stop==stop)
    assert(a.match.ticket.plan.free==(mode=="free"))
    assert((a.draw:find("P")~=nil)==(stop>=19))
    if stop>=19 then
        a:key("S",t) a:release("S",t+0.001)
        assert(not a.match.held.S)
        a:wheel(t+0.09)
        t+=0.13
        paint()
        local power=0
        for _,edge in ipairs(a.match.edges) do if edge[2]=="P" then power+=1 end end
        assert(power==2,"wheel and S map to POWER")
    end
    tap("pause")
    if stop>=19 then
        tap("practice")
        tap("watch")
        tap("reset")
        tap("back")
    end
    tap("quit")
    assert(Codec.witness(a.save)==before)
end
for _,size in ipairs({{320,568,"mobile"},{844,390,"mobile"},{1440,900,"desktop"},{768,1024,"gamepad"}}) do
    local function check(mode,stop) visit(size[1],size[2],size[3],mode,stop) end
    for _,stop in ipairs({0,14,18,19,24,199}) do check("free",stop) end
    check("fresh",0)
    check("challenge",15)
    check("stroke",24)
    if size[3]~="mobile" then check("continue",24) end
end
print("38 real menu departures, 4 safe areas, 3 input styles, previous save unchanged")
