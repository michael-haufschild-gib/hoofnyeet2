local runtime=game:GetService("RunService")
if not runtime:IsStudio() then return end
local players=game:GetService("Players")
local storage=game:GetService("ServerStorage")
local replication=game:GetService("ReplicatedStorage")
local encoding=game:GetService("EncodingService")
local ids=game:GetService("HttpService")
players.CharacterAutoLoads=false

local shared=replication:WaitForChild("Fury")
local server=script.Parent:WaitForChild("Server")
local Library=require(shared:WaitForChild("Library"))
local Authority=require(server:WaitForChild("Authority"))
local Warehouse=require(server:WaitForChild("Warehouse"))
local Profiles=require(server:WaitForChild("Profiles"))
local art=storage:WaitForChild("Art")
local profiles=Profiles.open(script,game,Enum.DataStoreRequestType,Instance)
local alive={}
local departures={}
local stopping=false
local channel=Instance.new("RemoteEvent")
channel.Name="FuryRun"
local gallery=Instance.new("RemoteEvent")
gallery.Name="FuryPictures"

local function open(player)
    if stopping or alive[player] then return end
    local function emit(tag,data)
        if player.Parent==players then channel:FireClient(player,tag,data) end
    end
    local function send(page,token,index)
        local part=art:FindFirstChild(page.."_"..index)
        if not part or player.Parent~=players then return end
        local bytes=encoding:Base64Decode(buffer.fromstring(require(part)))
        gallery:FireClient(player,page,token,index,bytes)
    end
    local record=Authority.new(player.UserId,profiles,Library,emit)
    alive[player]={run=record,sheets=Warehouse.new(Library),send=send}
end
local function close(player)
    local slot=alive[player]
    if not slot then return end
    alive[player]=nil
    local run=slot.run
    run:close(os.clock())
    if not run.done then departures[run.user]=run end
end
players.PlayerAdded:Connect(open)
players.PlayerRemoving:Connect(close)
for _,player in ipairs(players:GetPlayers()) do open(player) end
channel.OnServerEvent:Connect(function(player,tag,arg)
    local slot=alive[player]
    if not slot then return end
    local run=slot.run
    local now=os.clock()
    local ok=run:command(tag,arg,now)
    if ok and tag=="start" then
        run:start(ids:GenerateGUID(false),math.floor(now*1000000),now)
    elseif not ok and tag=="start" then
        channel:FireClient(player,"blocked")
    end
end)
gallery.OnServerEvent:Connect(function(player,page,token)
    local slot=alive[player]
    if slot then slot.sheets:open(page,token,os.clock()) end
end)
channel.Parent=replication
gallery.Parent=replication

local function advance(run,now)
    run:advance(8,now)
    if run:wantsIO(now) then task.spawn(run.io,run,now,true) end
end
local function drain(now)
    for id,run in pairs(departures) do
        advance(run,now)
        if run.done then
            departures[id]=nil
            if run.stale then warn("Fury: departed profile was not confirmed") end
        end
    end
end
runtime.Heartbeat:Connect(function()
    local now=os.clock()
    -- A reconnect can ask for a profile before its last settlement has drained.
    drain(now)
    for _,user in pairs(alive) do
        if not departures[user.run.user] then advance(user.run,now) end
        user.sheets:step(user.send)
    end
end)
game:BindToClose(function()
    stopping=true
    for player in pairs(alive) do close(player) end
    local limit=os.clock()+Authority.closeSeconds
    while next(departures) and os.clock()<limit do runtime.Heartbeat:Wait() end
    -- Wait can resume before the final Heartbeat listener runs.
    if next(departures) then drain(os.clock()) end
end)
