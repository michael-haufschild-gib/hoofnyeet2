local J=require("../work/cli/Fury/shared/js")
local book=require("../work/cli/Fury/shared/game_footwork")
local score=require("../work/cli/Fury/shared/game_types_command").commandShow
local Performance=require("../work/cli/Fury/localview/Performance")
local Draw=require("../work/cli/Fury/localview/Draw")
local data=require("../work/local/Library")
local clips=require("../work/performances")
local d=Draw.new(data,{actors=32,loot=20,popups=28,effects=32})
local stage=Performance.new(clips)
local frames,records,swaps,contacts=0,0,0,0
local function frame(at,portrait,practice)
    local width=if portrait then 320 else 816
    local height=if portrait then 390 else 285
    d:begin(width,height)
    local seen=stage:draw(d,at,width/2,height*0.82,width/560,height,practice)
    for i=1,d.n.art do
        local item=d.data.art[i]
        local cell=data.index[item.value]
        assert(cell,item.value)
        assert(J.finite(item.x) and J.finite(item.y) and item.w>0 and item.h>0)
        if item.crop then
            assert(item.crop[9]+item.crop[11]<=255 and item.crop[10]+item.crop[12]<=255)
        end
    end
    assert(d.over==0,"overflow")
    frames+=1
    return seen
end
for _,figure in J.iter(book.FOOTWORK) do
    local spec=score(figure.code)
    local clip=clips[figure.code]
    assert(clip and clip.finish>spec.ticks,figure.code)
    stage:start(figure.code,100)
    local distinct={}
    for _,row in ipairs(clip.frames) do
        frame(100+row[1],true,true)
        for i=1,d.n.art do
            local item=d.data.art[i]
            distinct[item.value]=true
        end
    end
    local entries=0
    for _ in pairs(distinct) do entries+=1 end
    assert(entries>=1,figure.code)
    assert(not frame(100+clip.finish,true,true))
    stage:start(figure.code,0)
    local count=0
    for i,blow in J.iter(spec.strikes) do
        for _,seat in pairs(clip.seats) do
            if seat[1]~=i then continue end
            assert(blow.tick==seat[3])
            local uid=100*i+seat[2]+1
            local ev={type="hit",source="special",uid=uid,x=-127,y=33,
                footwork={code=figure.code,strike=i,order=seat[2]}}
            stage:event({step=blow.tick},ev)
            local killed={type="kill",cause="special",actor="sheep",uid=uid}
            assert(stage:event({step=blow.tick},killed))
            assert(not stage:event({step=blow.tick},killed),"duplicate claim")
            count+=1
            contacts+=1
        end
        frame(blow.tick,false,false)
        frame(blow.tick+20,true,false)
        records+=1
    end
    swaps+=count
    stage:stop()
    assert(not frame(spec.ticks,true,false))
end
assert(swaps==contacts and contacts>=records)
print("Shared show clips, strike ticks, guest transfers, display frames, peak art",book.FOOTWORK.length,records,swaps,frames,d.high.art)
local function alley()
    local code="LLRLR.LRL"
    local function pan(at,practice)
        frame(at,true,practice)
        local pins,shift,guests=0,0,0
        for i=1,d.n.art do
            local node=d.data.art[i]
            if string.find(node.value,"m/LLRLR/9",1,true) then
                pins+=1
                if node.turn~=0 then shift+=1 end
            elseif string.find(node.value,"a/sheep",1,true) then guests+=1 end
        end
        local medal=d.n.text>0 and d.data.text[1].value=="★"
        return pins,shift,guests,medal
    end
    stage:start(code,0)
    local before,moving,_,early=pan(188,true)
    assert(before==10 and moving==0 and not early)
    local _,scattered,cast,practice=pan(234,true)
    assert(scattered>0 and cast>0 and practice,"no rehearsal gold")
    stage:start(code,0)
    stage:event({step=191},{type="footwork",code=code,strike=2})
    local standing,rolled,ghosts,miss=pan(234,false)
    assert(standing==10 and rolled==0 and ghosts==0 and not miss,"empty lane won the medal")
    stage:start(code,0)
    local contact={type="hit",source="special",uid=11,x=-112,y=33,footwork={code=code,strike=0,order=0}}
    stage:event({step=51},contact)
    local _,_,_,tooSoon=pan(191,false)
    local _,rotated,bodies,won=pan(234,false)
    assert(not tooSoon and rotated==scattered and bodies==0 and won,"survivor lost the medal or became a guest")
    stage:start(code,0)
    local _,_,_,stale=pan(234,false)
    assert(not stale,"medal leaked to next performance")
    stage:stop()
end
alley()
