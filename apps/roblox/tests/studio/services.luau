-- Engine doubles only. Every application module and both entry points come from the place.
local assets=require("../work/studio-fixture")
local function signal()
    local signals,event={},{}
    function event:Connect(handler)
        local handle={}
        function handle:Disconnect() signals[handle]=nil end
        signals[handle]=handler
        return handle
    end
    function event:fire(...)
        for _,handler in pairs(signals) do handler(...) end
    end
    return event
end

local stats={t=864.1,count=0,freed=0,writes=0,alive=0,peak=0,failOnce=false}
local runningStudio,drawing=false,false

local constructors,warmed,messages,acquisitions={},{},{},{}
local human
local sizes,origin={X=390,Y=844},{X=9,Y=35}
local function pair(x,y) return {X=x,Y=y} end
local function dispatch(remote)
    remote.OnClientEvent,remote.OnServerEvent=signal(),signal()
    function remote:FireServer(tag,value)
        assert(not drawing,"remote in PreRender")
        if self.Name=="FuryRun" then table.insert(messages,{tag,value})
        else table.insert(acquisitions,tag) end
        self.OnServerEvent:fire(human,tag,value)
    end
    function remote:FireClient(player,...)
        assert(not drawing and player==human)
        self.OnClientEvent:fire(...)
    end
end
local function object(kind)
    assert(not drawing,"Instance allocated in PreRender")
    local node={ClassName=kind,Name=kind,children={},Destroying=signal()}
    if kind=="Frame" then node.AbsolutePosition=origin node.AbsoluteSize=sizes end
    local proxy=setmetatable({},{
        __index=node,
        __newindex=function(self,k,v)
            stats.writes+=1
            if k=="Parent" then v.children[self.Name]=self end
            node[k]=v
        end,
    })
    function node:GetAttribute() return nil end
    function node:FindFirstChild(name) return self.children[name] end
    function node:WaitForChild(name) return assert(self.children[name],self.Name.." waiting for "..name) end
    function node:Destroy()
        self.Destroying:fire()
        if self.Parent then self.Parent.children[self.Name]=nil end
        if self.ClassName=="ImageLabel" then stats.freed+=1 end
        self.gone=true
    end
    if kind=="RemoteEvent" then dispatch(proxy) end
    constructors[kind]=(constructors[kind] or 0)+1
    return proxy
end
local function put(parent,name,kind)
    local child=object(kind or "Folder")
    child.Name,child.Parent=name,parent
    return child
end
local game=object("DataModel")
function game:GetService(name)
    assert(name~="DataStoreService","offline rehearsal requested durable access")
    assert(name~="ContentProvider" and name~="SoundService","unmapped audio requested a service")
    return self.children[name] or put(self,name)
end
function game:BindToClose(fn) self.exit=fn end
local service=game:GetService("RunService")
service.Heartbeat,service.PreRender=signal(),signal()
function service:IsStudio() return runningStudio end
local initial=game:GetService("ReplicatedFirst")
function initial:RemoveDefaultLoadingScreen() self.dismissed=true end
local players=game:GetService("Players")
human=put(players,"tester","Player")
human.UserId=-1
players.LocalPlayer=human
function players:GetPlayers() return {human} end
players.PlayerAdded,players.PlayerRemoving=signal(),signal()
local gui,input=put(human,"PlayerGui"),game:GetService("UserInputService")
input.PreferredInput={Name="Touch"}
for _,name in ipairs({"InputBegan","InputChanged","InputEnded","GamepadDisconnected","WindowFocusReleased","WindowFocused","TextBoxFocused"}) do
    input[name]=signal()
end
function input:GetFocusedTextBox() return nil end
local menu=game:GetService("GuiService")
menu.MenuOpened=signal()
local http=game:GetService("HttpService")
function http:GenerateGUID()
    stats.count+=1
    return "local-test-"..stats.count
end
local codec=game:GetService("EncodingService")
function codec:Base64Decode(b)
    local text=buffer.tostring(b)
    assert(#text%4==0)
    local pad=if text:sub(-2)=="==" then 2 elseif text:sub(-1)=="=" then 1 else 0
    return buffer.create(#text/4*3-pad)
end
function codec:GetDecompressedBufferSize(b) return assert(assets.sizes[buffer.len(b)],"unexpected page length") end
function codec:DecompressBuffer(b) return buffer.create(self:GetDecompressedBufferSize(b)) end
local images=game:GetService("AssetService")

function images:CreateEditableImage(opts)
    assert(not drawing,"EditableImage in PreRender")
    if stats.failOnce then stats.failOnce=false return nil end
    local image={Size=opts.Size}
    function image:WritePixelsBuffer(_,size,data)
        assert(buffer.len(data)==size.X*size.Y*4)
    end
    function image:Destroy()
        assert(not self.gone)
        self.gone=true
        stats.alive-=1
    end
    stats.alive+=1
    stats.peak=math.max(stats.peak,stats.alive)
    return image
end
local studio={
    game=game,Instance={new=object},UDim2={fromScale=pair,fromOffset=pair},
    Color3={fromRGB=function(r,g,b) return r*65536+g*256+b end},
    Vector2={new=pair,zero=pair(0,0)},Content={none=false,fromObject=function(b) return b end},
    os={clock=function() return stats.t end},
    task={spawn=function(fn,...) fn(...) end},
    Enum={Font={FredokaOne=1,SourceSansBold=2},ScaleType={Stretch=1},CompressionAlgorithm={Zstd=1},
        ScreenInsets={CoreUISafeInsets=1},UserInputState={Cancel="Cancel"},ZIndexBehavior={Global=1}},
    warn=function(reason) error(reason) end,
}
local scripts,entries,cache,busy={},{},{},{}
for path,body in pairs(assets.scripts) do
    local at=game
    for part in path:gmatch("[^/]+") do
        local normalized=part:gsub("%.server$",""):gsub("%.client$","")
        at=at.children[normalized] or put(at,normalized)
    end
    scripts[at]=body
    if path:match("%.client$") then entries.client=at end
    if path:match("%.server$") then entries.server=at end
end
setmetatable(studio,{__index=getfenv()})
local function invoke(node)
    local text=assert(scripts[node],"unknown script")
    if type(text)=="function" then return text() end
    local fn,problem=loadstring(text,node.Name)
    assert(fn,problem)
    local env=setmetatable({script=node},{__index=studio})
    setfenv(fn,env)
    return fn()
end
function studio.require(node)
    assert(not drawing,"require in PreRender")
    if cache[node] then return cache[node] end
    assert(not busy[node],"module cycle "..node.Name)
    if node.Parent.Name=="Poses" or node.Parent.Name=="Shows" then warmed[node.Name]=true end
    busy[node]=true
    local result=invoke(node)
    assert(result~=nil,node.Name)
    cache[node]=result
    busy[node]=nil
    return result
end
for node,body in pairs(scripts) do
    if type(body)=="string" then assert(loadstring(body,node.Name))
    else assert(type(body())=="string") end
end
invoke(entries.server)
invoke(entries.client)
assert(not initial.dismissed and not game.children.ReplicatedStorage.children.FuryRun)
runningStudio=true
invoke(entries.server)
invoke(entries.client)
assert(initial.dismissed and players.CharacterAutoLoads==false)
local profiles=require("./profile-service")
profiles.exercise(studio,entries.server,scripts[entries.server],signal)
local ui=gui:WaitForChild("HindLegsOfFury")
local root=ui:WaitForChild("SafeArea")
local function frame(elapsed)
    stats.t+=elapsed or 1/60
    service.Heartbeat:fire()
    drawing=true
    service.PreRender:fire()
    drawing=false
end
local waits=0
function service.Heartbeat:Wait()
    waits+=1
    assert(waits<180,"authority failed to drain")
    stats.t+=1/60
    self:fire()
end
return {
    sound=function()
        assert(not constructors.Sound and not constructors.SoundGroup)
        require("./voices")(studio,entries.client,scripts[entries.client],signal)
    end,
    stats=stats,
    constructors=constructors,
    warmed=warmed,
    messages=messages,
    acquisitions=acquisitions,
    human=human,
    input=input,
    players=players,
    studio=studio,
    game=game,
    menu=menu,
    ui=ui,
    root=root,
    pair=pair,
    origin=origin,
    frame=frame,
}
