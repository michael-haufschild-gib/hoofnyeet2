local runtime=game:GetService("RunService")
if not runtime:IsStudio() then return end
local initial=game:GetService("ReplicatedFirst")
local replication=game:GetService("ReplicatedStorage")
local players=game:GetService("Players")
local gui=players.LocalPlayer:WaitForChild("PlayerGui")
local screen=Instance.new("ScreenGui")
screen.Name="HindLegsOfFury"
screen.DisplayOrder=8
screen.ResetOnSpawn=false
screen.ZIndexBehavior=Enum.ZIndexBehavior.Global
screen.ScreenInsets=Enum.ScreenInsets.CoreUISafeInsets
local root=Instance.new("Frame")
root.Name="SafeArea"
root.Size=UDim2.fromScale(1,1)
root.BackgroundColor3=Color3.fromRGB(35,23,49)
root.BorderSizePixel=0
root.ClipsDescendants=true
root.Active=false
root.Parent=screen
local label=Instance.new("TextLabel")
label.Size=UDim2.fromScale(0.86,0.145)
label.AnchorPoint=Vector2.new(0.5,0.5)
label.Position=UDim2.fromScale(0.5,0.5)
label.TextScaled=true
label.TextColor3=Color3.fromRGB(255,199,66)
label.BackgroundTransparency=1
label.Font=Enum.Font.FredokaOne
label.Text="HOOF & YEET"
label.ZIndex=130
label.Parent=root
screen.Parent=gui
initial:RemoveDefaultLoadingScreen()

local function must(parent,name)
    local value=parent:WaitForChild(name,40)
    assert(value,"Missing "..name)
    return value
end
local function session()
    local connected={}
    local function hook(signal,handler)
        table.insert(connected,signal:Connect(handler))
    end
    local function clear()
        for _,handle in ipairs(connected) do handle:Disconnect() end
        table.clear(connected)
    end
    return hook,clear
end
local hook,clear=session()
local function attach(app,shared)
    local approvals=initial:FindFirstChild("FuryAudio")
    if not approvals then return end
    local function open()
        local Audio=require(shared:FindFirstChild("sound"):FindFirstChild("Audio"))
        return Audio.open(approvals,app.library)
    end
    local ok,audio=pcall(open)
    if not ok then warn("Fury: local audio unavailable") return end
    if not audio then return end
    app.audio=audio
    local input=game:GetService("UserInputService")
    hook(input.WindowFocusReleased,function() audio:focus(false) end)
    hook(input.WindowFocused,function() audio:focus(true) end)
end
local function listen(app)
    local audio=app.audio
    if not audio then return end
    if audio.score.failed or not pcall(audio.step,audio,app,os.clock()) then
        app.audio=nil
        if app.match then app.match.score=nil end
        audio:destroy()
        warn("Fury: local audio unavailable")
    end
end
local function begin()
    local shared=must(replication,"Fury")
    local channel=must(replication,"FuryRun")
    local sheets=must(replication,"FuryPictures")
    local app,view
    local first
    local function send(tag,data) channel:FireServer(tag,data) end
    hook(channel.OnClientEvent,function(tag,data)
        if app then app:receive(tag,data,os.clock()) else first={tag,data} end
    end)
    send("read")

    local kiln=must(shared,"kiln")
    local Library=require(must(shared,"Library"))
    local Gallery=require(must(kiln,"Gallery"))
    local pictures=Gallery.new(Library,require(must(initial,"Pixels")))
    local intro={screen="title"}
    local function request(page,token) sheets:FireServer(page,token) end
    hook(sheets.OnClientEvent,function(page,token,index,part)
        pictures:accept(page,token,index,part,os.clock())
    end)
    pictures:plan(intro)
    pictures:step(os.clock(),request)
    local function tick()
        local now=os.clock()
        if app and app.reload then pictures:retry() app.reload=nil end
        pictures:plan(if app and app.screen~="waiting" then app else intro)
        pictures:step(now,request)
        if not app then return end
        app.insignia=pictures.images[Library.index.logo[1]]~=nil
        local warmed=app.book:warm(app,pictures)
        if app.screen=="loading" then
            if pictures:blocked() then app:streamFailed(now)
            elseif pictures:ready() and warmed then app:ready(os.clock())
            else app.progress=pictures:progress() end
        elseif app.screen=="arena" and not pictures:ready() then
            app:hold(now)
        end
        if app.draw:prepareTreads(app.match and app.match.state) then
            view:reserve("tread",app.draw.caps.tread)
        end
        if app.draw:prepareActs(app.stage and app.stage.show) then
            view:reserve("art",app.draw.caps.art)
        end
        app:drain(os.clock(),send)
        listen(app)
    end
    hook(runtime.Heartbeat,tick)

    local App=require(must(kiln,"App"))
    local Pony=require(must(shared,"Pony"))
    local config=require(must(shared,"Config"))
    local Wardrobe=require(must(initial,"Wardrobe"))
    local shows=Wardrobe.new(shared,config.shows)
    local bind=require(must(initial,"Hands"))
    local Display=require(must(initial,"Screen"))
    app=App.new(Library,Pony,shows.poses,config.pools,shows)
    view=Display.new(root,app.draw.caps)
    if first then app:receive(first[1],first[2],os.clock()) end
    hook(screen.Destroying,function()
        clear()
        if app.audio then app.audio:destroy() end
        app:blur(os.clock())
        view:destroy()
        pictures:destroy()
    end)
    local device=bind(hook,app,root)
    local function draw()
        local size=root.AbsoluteSize
        if size.X<=0 or size.Y<=0 then return end
        local page=app:paint(os.clock(),size.X,size.Y,device())
        view:apply(page,pictures.images)
    end
    hook(runtime.PreRender,draw)
    label:Destroy()
    attach(app,shared)
end
local ok,problem=pcall(begin)
if not ok then
    clear()
    label.Text="Could not start Fury. Reopen the local place."
    warn(problem)
end
