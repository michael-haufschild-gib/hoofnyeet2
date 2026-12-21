local J=require("../work/cli/Fury/shared/js")
local sim=require("../work/cli/Fury/shared/game_def").furySim
local C=require("../work/cli/Fury/bank/Codec")
local function agree(a,b)
    if a==b then return end
    assert(type(a)=="table" and type(b)=="table" and J.is(a)==J.is(b))
    for k,v in pairs(a) do agree(v,b[k]) end
    for k in pairs(b) do assert(a[k]~=nil) end
end
local Match=require("../work/cli/Fury/kiln/Match")
local Server=require("../work/cli/Server/Replay")
local Save=require("../work/cli/Fury/shared/games_fury_src_save_save").FURY_SAVE
local function saved(level)
    local profile=Save.fresh()
    profile.run={seed=11,stop=level-1,tries=0,tally=sim.create({seed=11},J.new(0)).tally,perks=J.new(0)}
    profile.tutorialDone=true
    return profile
end
local steps=0
local function verifyRejected(level,edges)
    local ticket=Server.issue(12,"session","continue",saved(level),44,10,0,"transfer")
    local server=Server.new(ticket)
    local input={ticket.id,1,1,1,4,edges,{},"step"}
    assert(server:accept(12,input,10.1))
    server:drain(4)
    assert(server.problem=="invalid command" and server.ack==0)
end
verifyRejected(19,{{1,"P"}})
verifyRejected(19,{{1,"L"},{2,"LR"}})
verifyRejected(20,{{1,"L"},{2,"LR"},{3,"RP"}})
verifyRejected(20,{{1,"L"},{2,"cancel"},{3,"LR"}})
verifyRejected(19,{{1,"R"},{2,"RP"}})
verifyRejected(19,{{1,"sDown"},{2,"SP"}})
local Lesson=require("../work/cli/Fury/localview/Lesson")
local function rolled(rate)
    local room=Lesson.new(24,0,nil,2)
    local notes={{6,"L"},{24,"L"},{42,"P"},{60,"S"},{62}}
    local R=require("../work/cli/Fury/shared/games_fury_src_ui_moves_rehearsal")
    local frame=0
    for i,note in ipairs(notes) do
        local t=(note[1]-0.25)/120
        while (frame+1)/rate<t do
            frame+=1
            room.round=R.advancePractice(room.figure,room.round,R.practiceTick(1000*frame/rate))
        end
        if note[2] then
            room:down(i,note[2],t)
            if note[2]~="S" then room:up(i) end
        else room:up(4) end
    end
    assert(room.round.mode=="solo" and room.figure.code=="LLRR.LL")
    room.round=R.advancePractice(room.figure,room.round,64)
    assert(room.round.mode=="play" and room.round.call.kind=="complete")
    assert(room.round.tape[3].tick==notes[4][1])
    return notes,room
end
local function play(level,key,code,rate)
    local profile=saved(level)
    local origin=10
    local ticket=Server.issue(12,"session","continue",profile,44,origin,0,"transfer")
    local server=Server.new(ticket)
    local client=Match.new(C.unpack(C.pack(ticket)),origin)
    local actions=if level==25 then rolled(rate) else {{4,key},{24,key},{48,"P"},{68,"S"},{72}}
    local cursor=1
    local frame=0
    local observed={}
    local function send(now)
        local message=client:send()
        if not message then return end
        for _,edge in ipairs(message[6]) do table.insert(observed,edge) end
        assert(server:accept(12,message,now))
        while server.ack<server.received do
            server:drain(5)
            assert(not server.problem,server.problem)
        end
    end
    local finish=if level==25 then 166 else 144
    while client.run.tick<finish do
        frame+=1
        local now=origin+frame/rate
        while cursor<=#actions do
            local hit=actions[cursor]
            local at=origin+(66+hit[1]-0.25)/120
            if at>now then break end
            if hit[2] then
                client:down(cursor,hit[2],at)
                if hit[2]=="P" and level==4 then assert(not client.held[cursor],"locked POWER key captured") end
                if hit[2]~="S" then client:up(cursor,at,false) end
            else client:up(4,at,false) end
            cursor+=1
        end
        client:frame(now)
        if client.run.tick-server.tick>=17 then send(now) end
    end
    send(origin+frame/rate)
    local active=client.state.meter.special
    local performed=active and active.footwork
    assert((performed and performed.code)==code,"wrong performance at L"..level)
    if level==4 then
        assert(math.abs(60/client.state.grid.beat-127.6)<0.00001)
        assert(not client.state.footwork and not active)
        table.remove(actions,3)
    end
    assert(#observed==#actions)
    for i,edge in ipairs(observed) do
        local label=actions[i][2]
        assert(edge[1]==66+actions[i][1])
        assert(edge[2]==(if label=="S" then "sDown" else label or "sUp"))
    end
    agree(client.state,server.state)
    steps+=client.run.tick
end
for _,rate in ipairs({30,45,48,60,72,80,90,120,144}) do
    play(4,"L",nil,rate)
    play(20,"L","LLRR.LL",rate)
    play(23,"R",nil,rate)
    play(24,"R","LLRR.RR",rate)
end
print("L4 at 127.6 BPM and L20/23/24 earned transfer, ticks 4 24 48 68 + release 72, 9 frame rates",steps)

for _,rate in ipairs({30,40,45,48,60,72,80,90,120,144}) do
    play(25,"L","LLRR.LL",rate)
end
print("L25 Practice, Match and Server agree on the 18-tick example through all tempos, 10 frame rates")

local figure=require("../work/cli/Fury/shared/game_footwork").FOOTWORK[0]
local practice=require("../work/cli/Fury/shared/games_fury_src_ui_moves_rehearsal")
local chords=require("../work/cli/Fury/shared/games_fury_src_input").FURY_CHORDS
local function rehearse(rate,epoch,offset,gap,won,late)
    local save=saved(20)
    local ticket={rules=sim.rules,plan={seed=11,resume=save.run,free=false},save=save}
    local client=Match.new(ticket,epoch/1000)
    local hands=practice.PracticeFingers()
    local turn={mode="ready"}
    local nextFrame=epoch+29+2/3
    local function advance(ms)
        while nextFrame<ms do
            client:frame(nextFrame/1000)
            turn=practice.advancePractice(figure,turn,practice.practiceTick(nextFrame))
            nextFrame+=1000/rate
        end
    end
    local function event(key,ms,down)
        advance(ms)
        if down then
            client:down(key,key,ms/1000)
            local edge=hands.down(key,key,ms)
            turn=practice.practicePress(figure,turn,edge)
        else
            client:up(key,ms/1000,false)
            hands.up(key)
        end
    end
    local held=epoch+2200+offset
    for _,delta in ipairs({(late or 190)+370,370}) do
        event("L",held-delta,true)
        event("L",held-delta+65,false)
    end
    event("P",held-185,true)
    event("P",held-120,false)
    event("S",held,true)
    if gap then event("P",held+gap,true) end
    event("S",held+92,false)
    if gap then event("P",held+100,false) end
    advance(held+166)
    local active=client.state.meter.special
    local live=if active and active.footwork then active.footwork.side else J.null
    assert(live==practice.earnedSide(figure,turn),"fight and Practice disagree")
    assert(live==(if won then -1 else J.null),"wrong command protection")
end
for _,rate in ipairs({30,60}) do
    for _,epoch in ipairs({0,50000000}) do
        for _,offset in ipairs({0,3}) do
            rehearse(rate,epoch,offset,32.999,false)
            rehearse(rate,epoch,offset,chords.gapMs,false)
            rehearse(rate,epoch,offset,33.001,true)
            rehearse(rate,epoch,offset,nil,true,350)
            rehearse(rate,epoch,offset,nil,false,350.001)
        end
    end
end
local function namedMarks(canvas,room)
    local line={}
    for i=1,canvas.n.text do
        local mark=canvas.data.text[i]
        local value=mark.value
        for _,fragment in ipairs({"←","→","↑","↓","arrows","mouse","click","LB / L1","LT / L2"}) do
            assert(not value:find(fragment,1,true),"touch screen showed "..value)
        end
        if mark.z==104 and mark.color==canvas.ink then
            assert(mark.x-mark.w/2>=0 and mark.x+mark.w/2<=canvas.w)
            assert(mark.y-mark.h/2>=0 and mark.y+mark.h/2<=canvas.h)
            if value~="–" then assert(mark.w>=34 and mark.h>=7,value.." too small") end
            table.insert(line,value)
        end
    end
    local expected={}
    for _,box in J.iter(room.boxes) do
        local pads=practice.MOVE_CALLS[box.key].pads
        if pads.length==0 then table.insert(expected,"–") end
        for _,pad in J.iter(pads) do table.insert(expected,practice.MOVE_CALLS[pad].name) end
    end
    assert(table.concat(line,"|")==table.concat(expected,"|"),"thumb labels "..room.figure.code)
end

local function has(d,word,ink)
    for i=1,d.n.text do
        local row=d.data.text[i]
        if row.value==word and (not ink or row.color==ink) then return true end
    end
    return false
end

local function preview(room)
    local expected={
        [1]="HOOF twice. POWER, then SPECIAL.",
        [2]="YEET twice. The bench hits left.",
        [3]="POWER + SPECIAL. Lift both. SPECIAL.",
        [4]="Box 5 · HOOF + YEET together.",
        [7]="POWER on 5. YEET, then SPECIAL.",
        [9]="Pair on 4. POWER on 5.",
    }
    return expected[room.index+1] or "One box at a time. Tap pairs together."
end
local function coaching(app,now)
    for _=1,5 do app:command("next",now) end
    assert(app.studio.index==4)
    local function paint(device)
        local d=app:paint(now,390,844,device)
        assert(d.over==0)
        return d
    end
    local function attempt(taps,expected)
        now+=2
        app:command("reset",now)
        local start=now
        local held=nil
        local function touch(tick,key,hold)
            now=start+(tick+0.125)/120
            local box=assert(paint("mobile"):find(key))
            app:contact(key,"Touch",(box.x+box.r)/2,(box.y+box.b)/2,now)
            if held then app:release(held,now) end
            held=if hold then key else nil
            if not held then app:release(key,now) end
        end
        touch(0,"L")
        touch(24,"L")
        touch(56,"P")
        for _,edge in ipairs(taps) do touch(table.unpack(edge)) end
        assert(has(paint("mobile"),expected),app.studio.prompt)
        assert(practice.earnedSide(app.studio.figure,app.studio.round)==J.null)
    end
    attempt({{82,"R"},{88,"P"}},"Box 4 · Press both within 33 ms.")
    attempt({{82,"P"},{88,"R"}},"Box 4 · Press both within 33 ms.")
    attempt({{82,"P",true},{85,"R"},{109,"L"},{152,"P"}},"Box 6 late. Lift HOOF for POWER.")
    local take=app.studio.round
    for _,input in ipairs({"desktop","gamepad"}) do
        assert(has(paint(input),"Box 6 · POWER too late.") and app.studio.round==take)
    end
    assert(has(paint("mobile"),"Box 6 late. Lift HOOF for POWER.") and app.studio.round==take)
end

local function legend()
    local App=require("../work/cli/Fury/kiln/App")
    local book=require("../work/Showbook")
    local shows=table.clone(book)
    shows.clips=require("../work/performances")
    local art=require("../work/local/Library")
    local rig=require("../work/local/Pony")
    local poses=require("../work/local/Resources")
    local app=App.new(art,rig,poses,{actors=32,loot=20,popups=28,effects=32,show=shows.peak},shows)
    local now=100
    local function paint(device)
        local d=app:paint(now,320,568,device)
        assert(d.over==0)
        return d
    end
    for _,level in ipairs({20,24}) do
        app:receive("profile",C.pack(saved(level)),now)
        app:command("practice",now)
        assert(has(paint("mobile"),"HOOF twice. POWER, then SPECIAL."),app.studio.prompt)
        app:command("back",now)
    end
    app:receive("profile",C.pack(saved(197)),now)
    app:command("controls",now)
    assert(has(paint("mobile"),"Land 40 kicks. Tap SPECIAL when gold."))
    app:command("back",now)
    app:command("practice",now)
    assert(app.studio.limit==50)
    local function boards()
        for index,code in ipairs(shows.order) do
            shows.ready=code
            local detail=Lesson.new(nil,now,shows,index,nil,"Play")
            for _,size in ipairs({{320,480},{390,844},{568,320},{844,390},{768,1024},{1024,768},{1440,900}}) do
                local w,h=size[1],size[2]
                local d=app:paint(now,w,h,"mobile")
                assert(app.studio.index==index-1 and has(d,preview(app.studio)))
                namedMarks(d,app.studio)
                assert(d.over==0 and d:find("L") and d:find("P") and d:find("R") and d:find("S"))
                d:begin(w,h)
                detail:draw(d,app.layout,now,app.hero,"mobile")
                assert(d.over==0 and d:find("learn"))
                namedMarks(d,detail)
            end
            if index<50 then app:command("next",now) end
        end
    end
    boards()
    local d=paint("mobile")
    local target=assert(d:find("R"))
    app:contact("finger","Touch",(target.x+target.r)/2,(target.y+target.b)/2,now)
    app:release("finger",now)
    local round=app.studio.round
    assert(has(paint("mobile"),"YEET",d.plum) and round.tape.length==1)
    local controls=paint("gamepad")
    for _,label in ipairs({"LB / L1","LT / L2","A / ✕","RB / R1"}) do assert(has(controls,label)) end
    assert(has(controls,"→",d.plum))
    local keyboard=paint("desktop")
    assert(has(keyboard,"→",d.plum) and not has(keyboard,"LB / L1"))
    assert(has(paint("mobile"),"YEET",d.plum) and app.studio.round==round)
    coaching(app,now)
    local _,room=rolled(30)
    d:begin(320,568)
    room:draw(d,app.layout,now,app.hero,"mobile")
    assert(has(d,"Nailed it!"),room.prompt)
    assert(not d:find("song") and not d:find("speed") and d.over==0)
    local pair={tape=J.args({key="S"},{key="P",held="S"}),call={index=0}}
    assert(practice.pressedSigns(pair,0,1,"touch")=="SPECIAL\nPOWER")
    assert(practice.pressedSigns(pair,0,1)=="↑↓")
end
legend()
print("All 50 named commands and tap feedback through seven layouts, controller and keyboard")


print("Native Practice and arena agree on both sides of 33 and 350 ms",40)
