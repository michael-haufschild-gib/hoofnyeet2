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
local Store=require(server:WaitForChild("Store"))
local art=storage:WaitForChild("Art")
local profiles=Store.memory()
local alive={}
local departures={}
local channel=Instance.new("RemoteEvent")
channel.Name="FuryRun"
local gallery=Instance.new("RemoteEvent")
gallery.Name="FuryPictures"

local function open(player)
    if alive[player] then return end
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
    slot.run:close()
    if not slot.run.done then departures[slot.run]=true end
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
    run:advance(8)
    if run:wantsIO(now) then task.spawn(run.io,run,now,true) end
end
runtime.Heartbeat:Connect(function()
    local now=os.clock()
    for _,user in pairs(alive) do
        advance(user.run,now)
        user.sheets:step(user.send)
    end
    for run in pairs(departures) do
        advance(run,now)
        if run.done then departures[run]=nil end
    end
end)
game:BindToClose(function()
    for player in pairs(alive) do close(player) end
    local limit=os.clock()+15
    while next(departures) and os.clock()<limit do runtime.Heartbeat:Wait() end
end)
