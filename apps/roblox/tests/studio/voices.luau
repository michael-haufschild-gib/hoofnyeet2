local Listener=require("./listener")
local function privateBoot(d,studio,entry,body,signal)
    local world=studio.game
    local first=world:GetService("ReplicatedFirst")
    local shared=world:GetService("ReplicatedStorage"):WaitForChild("Fury")
    local save=studio.require(shared.children.shared.children.games_fury_src_save_save).FURY_SAVE.fresh()
    local profile=studio.require(shared.children.bank.children.Codec).pack(save)
    local channel={OnClientEvent=signal()}
    function channel:FireServer(action)
        assert(action=="read")
        self.OnClientEvent:fire("profile",profile)
    end
    local peers={Fury=shared,FuryRun=channel,FuryPictures={OnClientEvent=signal(),FireServer=function() end}}
    d.services.ReplicatedStorage={WaitForChild=function(_,name) return assert(peers[name]) end}
    d.services.ReplicatedFirst=setmetatable({
        FindFirstChild=function(_,name) if name=="FuryAudio" then return d.config end end,
    },{__index=first})
    local runtime=d.services.RunService
    local boot=assert(loadstring(body,entry.Name))
    setfenv(boot,setmetatable({script=entry},{__index=studio}))
    boot()
    local function frame()
        d:advance(1/60)
        runtime.Heartbeat:fire()
        runtime.PreRender:fire()
    end
    for _=1,12 do frame() end
    assert(d:count("barn-burner")==1 and d.requests["barn-burner"]==1)
    assert(d.requests.farm==1 and d.requests["boss-act1"]==1)
    local title=d:latest("barn-burner").voice
    assert(title.Looped and title.PlaybackRegion.Max==42 and title.Volume==0.4*0.72)
    d:advance(126)
    frame()
    assert(d:count("barn-burner")==1)
    local input=world:GetService("UserInputService")
    input.WindowFocusReleased:fire()
    assert(title.IsPlaying)
    frame()
    assert(title.SoundGroup.Volume>0 and title.SoundGroup.Volume<1)
    for _=1,18 do frame() end
    d:quiet()
    input.WindowFocused:fire()
    for _=1,12 do frame() end
    assert(d:count("barn-burner")==2)
    local gui=world:GetService("Players").LocalPlayer:WaitForChild("PlayerGui")
    gui:WaitForChild("HindLegsOfFury"):Destroy()
    d:closed()
    local plays=#d.starts
    frame()
    assert(#d.starts==plays)
end
local function approvals(d,Audio)
    local function denied()
        assert(not Audio.open(d.config,d.lib))
        assert(d.contacts==0 and #d.speakers==0 and not next(d.requests))
    end
    denied()
    local title=d:approve("barn-burner")
    for _,id in ipairs({0,-1,1.5,"12",math.huge}) do title.AssetId=id denied() end
    title.AssetId=1
    local release=d.config.Release
    d.config.Release=""
    denied()
    d.config.Release=release
    d.config.UniverseId=2
    denied()
    d.config.UniverseId=1
    local row=d:approve("farm")
    row.AssetId=title.AssetId
    denied()
    row.AssetId=2
    row.Digest=title.Digest
    denied()
    row.Digest=d.lib.score.farm[4]
    row.Tail=-1
    denied()
    row.Tail=0.01
    row.Revision=0
    denied()
    row.Revision=1
    table.insert(d.config.children,row)
    denied()
    table.remove(d.config.children)
    d:approve("boss-act1")
end
local function fight(d,studio,shared,Audio)
    local Match=studio.require(shared.children.kiln.children.Match)
    local server=studio.game:GetService("ServerScriptService"):WaitForChild("Server")
    local Replay=studio.require(server:WaitForChild("Replay"))
    local save=studio.require(shared.children.shared.children.games_fury_src_save_save).FURY_SAVE.fresh()
    local ticket=Replay.issue(1,"audio","fresh",save,11,d.now,0,d.lib.release)
    for _,id in ipairs({"lose","gumboot","plush-swing","fury-bell","kick","warning"}) do d:approve(id) end
    local audio=assert(Audio.open(d.config,d.lib))
    local m=Match.new(ticket,d.now,nil,audio.score)
    local app={match=m,save=save,screen="arena"}
    local function play(dt)
        d:advance(dt or 1/60)
        m:frame(d.now)
        assert(not audio.score.failed,audio.score.failed)
        m:send()
        audio:step(app,d.now)
    end
    local before=d:count("farm")
    assert(m.state.grid.zero==0.3)
    for _=1,17 do play() end
    assert(d:count("farm")==before)
    for _=1,30 do play() end
    assert(d:count("farm")==before+1)
    local field=d:latest("farm").voice
    assert(field.IsPlaying and field.Looped and field.PlaybackSpeed==1)
    assert(math.abs(field.TimePosition-(m.renderS-0.3))<0.001)
    local tick=m.run.tick
    m:pause()
    app.screen="pause"
    audio:step(app,d.now)
    assert(field.IsPlaying)
    d:advance(9)
    d:quiet()
    m:resume(d.now)
    app.screen="arena"
    play(0)
    assert(m.run.tick==tick and d:count("farm")==before+2)
    field=d:latest("farm").voice
    assert(math.abs(field.TimePosition-(tick/120-0.3))<0.001)
    for _=1,12 do play() end
    local prior=m.run.tick
    play(1.2)
    assert(m.run.tick==prior and d:count("farm")==before+3)
    assert(math.abs(d:latest("farm").voice.TimePosition-(prior/120-0.3))<0.001)
    for _=1,900 do
        play(1/30)
        if m.deadAt then break end
    end
    assert(m.deadAt and d:count("lose")==1)
    app.screen="loss"
    for _=1,10 do play(0.5) end
    d:quiet()
    assert(d:count("lose")==1 and d:count("farm")==before+3)
    local first=#d.starts
    assert(m:restart(d.now))
    app.screen="arena"
    local go=m.state.goTick
    assert(go and go>360)
    while m.run.tick<go+60 do play() end
    local stamp=0
    for i=first+1,#d.starts do
        local note=d.starts[i]
        if note.name=="gumboot" then
            stamp+=1
            assert(note.rate==({0.8,1,1.25})[stamp])
        end
    end
    assert(stamp==3 and d:count("fury-bell")==1 and d:count("farm")==before+4)
    audio:destroy()
    d:closed()
end
local function recordings(studio,shared,lib)
    local modules=shared.children.shared.children
    local J=studio.require(modules.js)
    local moves=studio.require(modules.game_footwork).FOOTWORK
    local cues=studio.require(modules.games_fury_src_audio_foley).FOOTWORK_FOLEY
    local Score=studio.require(shared.children.sound.children.Score)
    local count=0
    for _,track in pairs(lib.score) do
        assert(track[1]>track[2] and track[2]>=0 and #track[4]==64)
        count+=1
    end
    assert(count==167 and moves.length==50)
    for _,figure in J.iter(moves) do
        local score=Score.new()
        score:lesson({figure=figure},5)
        assert(#score.queue==cues[figure.code].length,figure.code)
        for _,row in ipairs(score.queue) do
            assert(lib.score[row.sound] and row.gain>0 and row.rate>0)
            assert(row.whenS>=0 and row.whenS<5 and row.bus=="sfx")
        end
    end
end
return function(studio,entry,body,signal)
    local shared=studio.game:GetService("ReplicatedStorage"):WaitForChild("Fury")
    local lib=studio.require(shared.children.Library)
    assert(#lib.score.farm[4]==64 and lib.score.afterlife[2]==5)
    local d=Listener.install(studio,signal,lib)
    local Audio=studio.require(shared:WaitForChild("sound"):WaitForChild("Audio"))
    approvals(d,Audio)
    recordings(studio,shared,lib)
    privateBoot(d,studio,entry,body,signal)
    fight(d,studio,shared,Audio)
    require("./score")(studio,signal,shared,lib,Audio)
end
