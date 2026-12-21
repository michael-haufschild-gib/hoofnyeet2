local Listener=require("./listener")

local function close(a,b)
    assert(math.abs(a-b)<0.00001,tostring(a).." expected "..tostring(b))
end
local function music(track,rate,zero)
    return {type="music",track=track,rate=rate,zero=zero}
end
local function clocks(scene)
    local d,tick,app=scene({"afterlife","boss-act3"})
    tick(0,music("afterlife",1.2,0.3))
    tick(2)
    tick(35)
    d:quiet()
    tick(36)
    local song=d:latest("afterlife").voice
    assert(song.Looped and song.PlaybackSpeed==1.2 and song.Volume==0.4)
    close(song.PlaybackRegion.Min,5.037)
    close(song.PlaybackRegion.Max,30.037)
    close(song.TimePosition,5.037)
    -- Three full wraps and part of the fourth, crossing the five-second origin.
    tick(9036)
    close(song.TimePosition,20.037)
    song.TimePosition+=0.12
    tick(9038)
    tick(9054)
    song.TimePosition-=0.12
    tick(9120)
    assert(d:count("afterlife")==1)
    song.TimePosition-=0.11
    tick(9122)
    tick(9151)
    assert(d:count("afterlife")==1)
    tick(9153)
    assert(d:count("afterlife")==2 and song.IsPlaying)
    local nextSong=d:latest("afterlife").voice
    close(nextSong.TimePosition,21.207)
    tick(9170)
    assert(not song.IsPlaying and nextSong.SoundGroup.Volume==1)
    app.save.music=false
    tick(9171)
    tick(9176)
    assert(nextSong.IsPlaying and nextSong.SoundGroup.Volume<1)
    app.save.music=true
    tick(9177)
    assert(d:count("afterlife")==2,"unmute layered a fading track")
    app.save.music=false
    tick(9185)
    d:quiet()
    app.save.music=true
    tick(9200)
    assert(d:count("afterlife")==3)
    close(d:latest("afterlife").voice.TimePosition,21.677)
    tick(9300,music("boss-act3",1.05,9336/120))
    tick(9312)
    assert(d:latest("afterlife").voice.IsPlaying and d:count("boss-act3")==0)
    tick(9326)
    tick(9336)
    local boss=d:latest("boss-act3").voice
    assert(boss.PlaybackSpeed==1.05 and boss.Looped)
    tick(9370)
    assert(not d:latest("afterlife").voice.IsPlaying)
    d.fail["boss-act3"]="stuck"
    for i=1,300 do tick(9370+i*2) end
    assert(d:count("boss-act3")==2,"stalled decoder retriggered")
    d:quiet()
    app.audio:destroy()
    d:closed()
end
local function clear(scene)
    local d,tick,app=scene({"farm","kick","win","crowd","fury-bell","explosion","wind","upgrade"})
    tick(0,music("farm",1,0.3))
    for i=1,24 do tick(i*2) end
    local s=app.match.state
    local strike={type="kick",grade="perfect",side=-1}
    s.phase="boss"
    tick(60,strike,strike)
    tick(60,strike)
    local kick=d:latest("kick").voice
    assert(kick.IsPlaying and not kick.Looped and d:count("kick")==1)
    assert(kick.PlaybackSpeed>=1.06 and kick.PlaybackSpeed<=1.18 and kick.Volume==0.52)
    s.phase,s.since="clear",72/120
    tick(72,{type="kill",kind="boss"},{type="rank",hat="helm"},strike)
    assert(d:count("explosion")==1 and d:count("kick")==1 and d:count("win")==0)
    tick(131)
    assert(not d:latest("farm").voice.IsPlaying and d:count("win")==0)
    tick(132)
    assert(d:count("win")==1 and not d:latest("win").loop)
    tick(147)
    tick(164)
    assert(d:count("fury-bell")==1 and d:count("crowd")==1)
    tick(382)
    assert(d:count("upgrade")==1)
    s.phase="travel"
    tick(476,{type="phase",phase="travel"})
    assert(d:count("wind")==1)
    s.phase,s.stop="intro",1
    tick(610,music("farm",1,646/120))
    tick(645)
    d:quiet()
    tick(646)
    assert(d:count("farm")==2 and d:count("win")==1)
    tick(676,music("boss-act1",1,712/120))
    tick(697)
    assert(d:latest("farm").voice.SoundGroup.Volume==1,"missing boss recording cut field early")
    tick(702)
    tick(714)
    d:quiet()
    app.audio:destroy()
    d:closed()
end
local function unavailable(scene)
    local d,tick,app=scene({"farm","boss-act1","kick","warning","plush-swing","lose"})
    d.fail.farm="wrong"
    d.fail["boss-act1"]="hang"
    d.fail.kick="cold"
    d.fail.warning="error"
    d.fail["plush-swing"]="missing"
    tick(0,music("farm",1,0))
    for i=1,30 do tick(i) end
    tick(40,{type="kick",grade="good"},{type="windup"},{type="kick",grade="whiff"})
    tick(51)
    for _,v in ipairs(d.speakers) do
        if d.names[v.SoundId]=="kick" then v.IsLoaded=true v.TimeLength=d.length[v.SoundId] end
    end
    tick(60)
    assert(#d.starts==0)
    tick(640,music("boss-act1",1,640/120))
    assert(coroutine.resume(d.delayed["boss-act1"]))
    tick(660)
    assert(#d.starts==0)
    for _,id in ipairs({"farm","boss-act1","plush-swing","kick","warning"}) do
        assert(d.requests[id]==1,id)
    end
    app.match.state.phase="dead"
    tick(664)
    assert(d:count("lose")==1)
    app.audio:destroy()
    d:closed()
end
local function props(scene)
    local d,tick,app=scene({"wringer","blood-bag","court-clobber","tissue-stretch","splat"})
    tick(0)
    for t=1,8 do tick(t) end
    app.match.state.phase="wave"
    local function fire()
        return {type="special",stage="fire",footwork={code="LRRL.LL",side=-1}}
    end
    local function hit(n,i)
        return {type="hit",uid=i,footwork={code="LRRL.LL",strike=n,order=0}}
    end
    local function kill(i) return {type="kill",kind="grunt",uid=i,cause="special"} end
    tick(10,fire())
    assert(d:count("wringer")==1)
    close(d:latest("wringer").rate,0.82*(1-0.019))
    tick(32)
    tick(105,hit(1,10))
    assert(d:count("blood-bag")==0 and d:count("tissue-stretch")==1)
    tick(180,hit(2,11),kill(11))
    assert(d:count("splat")==1)
    tick(210,fire())
    tick(232,hit(0,12))
    assert(d:count("court-clobber")==1 and d:count("blood-bag")==0)
    tick(305)
    tick(380)
    tick(400,fire())
    tick(422,hit(0,13),hit(0,14),kill(14))
    assert(d:count("blood-bag")==1 and d:count("tissue-stretch")==1)
    app.match.run.paused=true
    app.screen="practice"
    local lesson={figure={code="LRRL.LL",side=1},playback="playing",first=d.now}
    app.studio=lesson
    local function frame(dt) d:advance(dt) app.audio:step(app,d.now) end
    frame(0)
    close(d:latest("wringer").rate,0.82*(1+0.019))
    frame(10/120)
    lesson.frozen=d.now
    frame(0)
    frame(5)
    d:quiet()
    lesson.first+=d.now-lesson.frozen
    lesson.frozen=nil
    frame(12/120)
    assert(d:count("blood-bag")==2 and d:count("wringer")==4)
    frame(1/120)
    lesson.playback=nil
    frame(0)
    frame(2)
    d:quiet()
    assert(d:count("tissue-stretch")==1 and d:count("splat")==2)
    app.audio:destroy()
    d:closed()
end
local function workshop(scene)
    local d,tick,app=scene({"fury-rush","fury-bell","lose","laugh","office","wind","gumboot","metalcrash"})
    local s=app.match.state
    s.phase,s.stop,s.levelStep="demolition",15,0
    s.demolition={ticks=0,target="trabant",lap=0,damage=0}
    for t=0,16 do tick(t) end
    assert(d:count("fury-rush")==1)
    local music=d:latest("office")
    close(music.rate,0.9)
    close(music.voice.TimePosition,16*60/116+16/120*0.9)
    tick(66)
    tick(186)
    tick(306)
    tick(426)
    assert(d:count("gumboot")==3 and d:count("fury-bell")==1)
    tick(472,{type="kick",grade="good",demolition={reaction="break"}})
    assert(d:count("metalcrash")==1)
    s.demolition.ticks=5400
    tick(5825)
    tick(5897)
    assert(d:count("fury-bell")==2 and d:count("laugh")==1)
    tick(6245)
    assert(d:count("lose")==1 and d:latest("lose").rate==0.84)
    tick(6305)
    assert(d:count("wind")==1)
    app.audio:destroy()
    d:closed()
end
local function pressure(scene)
    local ids={"jump","boing","ring","rebound","snaps","piano","gore-ignite","splat","coin",
        "crowd","squish","warning","boneclatter","kick","tooth-plink"}
    local d,tick,app=scene(ids)
    app.save.music=false
    tick(0)
    for i=1,10 do tick(i) end
    assert(#d.speakers==20 and #d.groups==16 and #d.tweens==32)
    app.match.state.phase="wave"
    tick(16,{type="shot"},{type="flip"},{type="armed"},{type="block"},
        {type="stage",action="spring"},{type="piano"},{type="rampage",on=true},
        {type="kill",kind="grunt"},{type="coins",n=1},{type="combo"},
        {type="beans"},{type="windup"},{type="hurt"},{type="kick",grade="perfect"})
    assert(d:count("boneclatter")==1 and d:count("kick")==1)
    assert(#d.starts==12)
    tick(22)
    local n=0
    for _,v in ipairs(d.speakers) do if v.IsPlaying then n+=1 end end
    assert(n==12,n)
    tick(23,{type="kick",grade="good",d=0,side=-1},{type="clang",side=-1})
    assert(d:count("tooth-plink")==1 and d:count("kick")==1)
    app.save.effects=false
    tick(24)
    tick(29)
    d:quiet()
    local starts=#d.starts
    app.save.effects=true
    tick(30)
    assert(#d.starts==starts)
    for i=31,90 do tick(i,{type="kick",grade="perfect"}) end
    assert(#d.groups==16 and #d.speakers==20 and #d.tweens==32)
    app.audio:destroy()
    d:closed()
end
return function(studio,signal,shared,lib,Audio)
    local J=studio.require(shared.children.shared.children.js)
    local sim=studio.require(shared.children.shared.children.game_def).furySim
    local function scene(keys)
        local d=Listener.install(studio,signal,lib)
        for _,key in ipairs(keys) do d:approve(key,if key=="afterlife" then 0.037 else 0) end
        local s=sim.create({seed=11},J.new(0))
        local m={state=s,run={paused=false}}
        local audio=assert(Audio.open(d.config,lib))
        local app={save={effects=true,music=true},match=m,screen="arena",audio=audio}
        local function tick(t,...)
            d:advance((t-s.step)/120)
            s.time,s.step=t/120,t
            m.now,m.renderS=d.now,s.time
            audio.score:tick(t,J.args(...),s)
            audio:step(app,d.now)
        end
        return d,tick,app
    end
    clocks(scene)
    clear(scene)
    unavailable(scene)
    props(scene)
    workshop(scene)
    pressure(scene)
end
