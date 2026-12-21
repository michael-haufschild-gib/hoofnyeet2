-- Replay the replay triple with real server admission and independent physical presses.
local J=require("../work/cli/Fury/shared/js")
local function same(a,b)
    if a==b then return end
    assert(type(a)=="table" and type(b)=="table" and J.is(a)==J.is(b))
    for key,item in pairs(a) do same(item,b[key]) end
    for key in pairs(b) do assert(a[key]~=nil) end
end
local C=require("../work/cli/Fury/bank/Codec")
local Match=require("../work/cli/Fury/kiln/Match")
local Replay=require("../work/cli/Server/Replay")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local controls=require("../work/cli/Fury/shared/games_fury_src_controls").furyControls
local Stage=require("../work/cli/Fury/localview/Stage")
local Draw=require("../work/cli/Fury/localview/Draw")
local Gallery=require("../work/cli/Fury/kiln/Gallery")
local charge=require("../work/cli/Fury/shared/game_combat_charge")
local library=require("../work/local/Library")
local Pony=require("../work/local/Pony")
local poses=require("../work/local/Resources")
local shows=require("../work/performances")
local book=require("../work/Showbook")
local free=require("../work/chain")
local spent=require("../work/paid")
local cost=require("../work/cli/Fury/shared/game_types_special").specialCost
local profile=Save.fresh()
profile.run=free.opening.resume
profile.tutorialDone=true
local caps={actors=32,loot=20,popups=28,effects=32,show=book.peak}
local d=Draw.new(library,caps)
local blank={left=0,right=0,top=0,bottom=0}
local function trial(tape,w,h,device,hz)
    local grid=controls({width=w,height=h,safe=blank},device,true)
    local stage=Stage.new(Pony,poses,caps,shows)
    local gallery=Gallery.new(library,nil)
    local origin=13
    local ticket=Replay.issue(719,"triple","continue",profile,123,origin,0,library.release)
    local server=Replay.new(ticket)
    local launch,hit,awards,kicks,loans,maxLive=0,0,0,0,0,0
    local owned={}
    local paid=0
    local function see(s,ev,tick)
        stage:event(s,ev,profile)
        if ev.type=="special" and ev.footwork and ev.stage=="fire" then
            local target=tape.launches[launch]
            assert(target[0]==tick and target[1]==ev.footwork.code)
            launch+=1
            assert(charge.specialCharge(s)==cost(s.stop) and not s.tally.lastSpecial,"POWER spent the ready bank")
            assert(stage.show.code==target[1] and stage.show.live,"needs independent performers")
            assert(#stage.show.live==launch,"replaced a prior act")
        elseif ev.type=="special" and ev.stage=="fire" then
            assert(tape==spent and tick==455 and ev.id=="copter")
            assert(#stage.show.live==3 and s.meter.backing.length==3)
            paid+=1
        elseif ev.type=="footwork" then
            local target=tape.awards[awards]
            assert(target[0]==tick and target[1]==ev.code)
            awards+=1
        elseif ev.type=="kick" then
            local target=tape.kicks[kicks]
            assert(target[0]==tick and target[1]==ev.side)
            assert(stage.pony.when==tick and stage.pony.side==ev.side)
            kicks+=1
        elseif ev.type=="hit" and ev.footwork then
            local target=tape.hits[hit]
            assert(target[0]==tick and target[1]==ev.footwork.code and target[2]==ev.uid)
            owned[ev.uid]=ev.footwork.code
            hit+=1
        elseif ev.type=="kill" and owned[ev.uid] then
            local performer=assert(stage.show:find(owned[ev.uid]),"a command's cutout lost its performer")
            local found=0
            for _,guest in pairs(performer.actors) do
                if guest.uid==ev.uid and guest.key=="a/"..ev.actor then found+=1 end
            end
            assert(found==1,"lost or duplicate loan "..ev.uid)
            loans+=1
        end
    end
    local match=Match.new(C.unpack(C.pack(ticket)),origin,see)
    local app={stage=stage,screen="arena",match=match,book=book}
    local cursor,frame=0,0
    local last={}
    while match.run.tick<tape.endTick do
        frame+=1
        local now=origin+math.min(tape.endTick/120,frame/hz)+0.000001
        while cursor<tape.inputs.length do
            local row=tape.inputs[cursor]
            local when=origin+(row[0]-0.25)/120
            if when>now then break end
            local raw=row[1]
            if raw=="sUp" then match:up("S",when,false)
            else
                local key=if raw=="sDown" then "S" elseif type(raw)=="table" then raw.key else raw
                match:down(key,key,when)
                if key~="S" then match:up(key,when+0.0001,false) end
            end
            cursor+=1
        end
        local rendered=match:frame(now)
        local s=match.state
        assert(not match.broken and not match.run.paused)
        if match.run.tick-server.tick>=12 or match.run.tick==tape.endTick then
            assert(server:accept(719,match:send(),now))
            server:drain(24)
            assert(not server.problem and server.ack==match.seq,server.problem)
            assert(server.state.tally.score==s.tally.score)
        end
        gallery:plan(app)
        d:begin(w,h)
        stage:draw(d,s,rendered.ctx.renderTime,grid)
        assert(d.over==0)
        for i=1,d.n.art do
            local row=d.data.art[i]
            local rect=assert(library.index[row.value],row.value)
            assert(gallery.wanted[rect[1]]~=nil,row.value)
            assert(J.finite(row.x) and J.finite(row.y) and row.h>0 and row.w>0)
        end
        if stage.show.live then
            maxLive=math.max(maxLive,#stage.show.live)
            for _,act in ipairs(stage.show.live) do
                assert(act.frame>=(last[act.code] or 0),"rewound another act")
                last[act.code]=act.frame
            end
        end
        if s.step>=316 and s.step<=320 then
            local pose=stage.pony:stance(s,s.step)
            assert(stage.pony.presented==pose and stage.pony.act==pose,"kick hidden by performance")
        end
    end
    same(match.state,server.state)
    assert(cursor==tape.inputs.length and launch==3 and awards==tape.awards.length and hit==tape.hits.length and loans==hit and maxLive==3)
    assert(kicks==tape.kicks.length and charge.specialCharge(match.state)==charge.specialCharge(server.state))
    assert(#server.writes==0)
    if tape==free then
        assert(paid==0 and server.state.tally.lastSpecial==nil and awards==3 and hit==4)
        assert(charge.specialCharge(match.state)==cost(match.state.stop))
    else
        assert(paid==1 and server.state.tally.lastSpecial.uses==1 and hit==2)
        assert(charge.specialCharge(match.state)==0)
    end
    return d.high.art
end
for _,row in ipairs({{320,568,"mobile",30},{844,390,"mobile",48},{768,1024,"mobile",60},{1440,900,"desktop",120}}) do
    local n=trial(free,table.unpack(row))
    trial(spent,table.unpack(row))
    print("Independent 3 POWER acts, 4 body transfers, 1 paid alternative SPECIAL, stamped kicks and server state",row[1],row[2],row[4],n)
end
local Company=require("../work/cli/Fury/localview/Company")
local company=Company.new(shows)
local dual={step=10,meter={}}
local function launch(code)
    company:event(dual,{type="special",stage="fire",footwork={code=code}})
end
local function wound(code,id)
    company:event(dual,{type="hit",uid=id,x=-117,y=10,source="special",footwork={code=code,strike=0,order=0}})
end
local function claim(uid,kind)
    return company:event(dual,{type="kill",uid=uid,cause="special",actor="sheep",kind=kind})
end
launch("LLRR.LL")
launch("LLRR.RR")
wound("LLRR.LL",3)
wound("LLRR.RR",3)
assert(claim(3,"tank") and not claim(3,"tank"))
assert(not next(company.live[1].actors) and next(company.live[2].actors))
wound("LLRR.LL",4)
company:event(dual,{type="hit",uid=4,x=1,y=0})
assert(not claim(4,"grunt"))
for _,kind in ipairs({"boss","pinata"}) do
    wound("LLRR.LL",5)
    assert(not claim(5,kind))
end
wound("LLRR.LL",6)
dual.step+=1
assert(not claim(6,"grunt"),"stale request")
company:stop()
local initial=d.caps.art
for _,code in ipairs(book.order) do launch(code) end
assert(d:prepareActs(company))
local count=d.caps.art
local peak=0
for tick=dual.step,dual.step+600 do
    d:begin(320,568)
    company:draw(d,dual,tick,160,350,0.53,397,{})
    peak=math.max(peak,d.n.art)
    for i=1,d.n.art do
        assert(not d.data.art[i].value:find("a/sheep",1,true),"invented miss victim")
    end
    assert(d.over==0 and d.n.text==0,"medal or overflow on an empty lane")
end
assert(not next(company.live) and not company.code)
assert(d:prepareActs(nil) and d.caps.art==initial and #d.data.art==initial)
print("Single final claimant, no boss or bank loans, all 50 overlapping misses and released reserves",peak,count,initial)
