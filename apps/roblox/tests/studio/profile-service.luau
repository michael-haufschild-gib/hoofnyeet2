local types={StandardRead=9,StandardWrite=10}
local factory={new=function(kind)
    assert(kind=="DataStoreGetOptions")
    return {UseCache=true}
end}
local Double={}
function Double.new()
    local world={GameId=82,studio=true,contacts=0}
    local config={PrivateTestProfiles=true,TestUniverseId=82}
    function config:GetAttribute(key) return self[key] end
    local service={data={},info={},calls=0,reads=0,writes=0,changes=0,budget={[9]=50,[10]=50}}
    function world:IsStudio() return self.studio end
    function world:GetService(id)
        if id=="RunService" then return self end
        assert(id=="DataStoreService")
        self.contacts+=1
        return service
    end
    function service:GetDataStore(name,scope)
        assert(name=="Fury_Studio_Rehearsal_v1" and scope=="PrivateTest")
        self.calls+=1
        if self.denied then error("access denied") end
        return self
    end
    function service:GetRequestBudgetForRequestType(kind)
        assert(self.budget[kind])
        if self.outage then error("budget offline") end
        return self.budget[kind]
    end
    function service:GetAsync(key,options)
        assert(options.UseCache==false)
        self.reads+=1
        if self.hangRead then coroutine.yield() end
        if self.unavailable then error("read failed") end
        return self.data[key],self.info[key]
    end
    function service:UpdateAsync(key,transform)
        self.writes+=1
        if self.hangWrite then coroutine.yield() end
        local value,owners,tags=transform(self.data[key],self.info[key])
        if value==nil then return nil end
        self.changes+=1
        self.data[key]=value
        self.info[key]={
            GetUserIds=function() return owners end,
            GetMetadata=function() return tags end,
        }
        if self.hangAck then coroutine.yield() end
        if self.lostAck then error("connection lost after commit") end
        return value,self.info[key]
    end
    return config,world,service,types,factory
end

local function rehearsal(studio,entry,body,signal)
    local config,world,db,requests,constructor=Double.new()
    config.Parent=entry.Parent
    local players={PlayerAdded=signal(),PlayerRemoving=signal(),GetPlayers=function() return {} end}
    local remotes={}
    local function create(kind)
        if kind~="RemoteEvent" then return constructor.new(kind) end
        local remote={OnServerEvent=signal()}
        function remote:FireClient(user,tag,value)
            assert(user.Parent==players)
            user.tag,user.value=tag,value
        end
        table.insert(remotes,remote)
        return remote
    end
    local serial=0
    local ids={GenerateGUID=function()
        serial+=1
        return "studio-"..serial
    end}
    local base=world.GetService
    function world:GetService(name)
        if name=="Players" then return players end
        if name=="HttpService" then return ids end
        if name=="RunService" or name=="DataStoreService" then return base(self,name) end
        return studio.game:GetService(name)
    end
    function world:BindToClose(fn) self.exit=fn end
    world.Heartbeat=signal()
    local clock={time=1,waits=0,warnings=0}
    function clock:step(seconds)
        self.time+=seconds
        world.Heartbeat:fire()
    end
    function world.Heartbeat:Wait()
        clock.waits+=1
        assert(clock.waits<=15,"server failed to close")
        if clock.waits==15 then clock.time+=1 else clock:step(1) end
    end
    local server=assert(loadstring(body,entry.Name))
    setfenv(server,setmetatable({
        script=config,game=world,Enum={DataStoreRequestType=requests},Instance={new=create},
        os={clock=function() return clock.time end},
        warn=function(text)
            assert(text=="Fury: departed profile was not confirmed")
            clock.warnings+=1
        end,
    },{__index=studio}))
    server()
    local remote=if remotes[1].Name=="FuryRun" then remotes[1] else remotes[2]
    assert(remote.Name=="FuryRun" and db.calls==0)
    return players,world,db,clock,remote.OnServerEvent
end

-- A return to the same server must observe its own pending departure before starting.
function Double.exercise(studio,entry,body,signal)
    local players,world,db,clock,channel=rehearsal(studio,entry,body,signal)
    local root=world:GetService("ReplicatedStorage"):WaitForChild("Fury")
    local function module(dir,name) return studio.require(root:WaitForChild(dir):WaitForChild(name)) end
    local Store=studio.require(entry.Parent:WaitForChild("Server"):WaitForChild("Store"))
    local Match=module("kiln","Match")
    local C=module("bank","Codec")
    local save=module("shared","games_fury_src_save_save").FURY_SAVE.fresh()
    save.run=module("shared","game_def").furySim.create({seed=45},module("shared","js").new(0)).checkpoint
    local memory=Store.memory()
    assert(Store.commit(memory,44,Store.transaction({rev=0},"first",save))=="accepted")
    db.data["fury-44"]=memory:read("fury-44")
    local function join(id)
        local user={UserId=id,Parent=players}
        players.PlayerAdded:fire(user)
        channel:fire(user,"read")
        return user
    end
    local function play(user)
        channel:fire(user,"start","continue")
        assert(user.tag=="ticket")
        local client=Match.new(C.unpack(user.value),clock.time)
        clock:step(0.051)
        client:frame(clock.time)
        channel:fire(user,"input",client:send())
        assert(client.run.tick==6)
    end
    local first=join(44)
    clock:step(0.1)
    assert(first.tag=="profile" and C.unpack(first.value).run.seed==45)
    play(first)
    db.budget[10]=0
    players.PlayerRemoving:fire(first)
    first.Parent=nil
    local rejoined,other=join(44),join(45)
    clock:step(0.1)
    assert(not rejoined.tag and other.tag=="profile" and db.reads==2 and db.writes==0)
    db.budget[10]=10
    clock:step(1.01)
    clock:step(0.01)
    assert(rejoined.tag=="profile" and db.reads==3 and db.changes==1)
    assert(C.unpack(rejoined.value).run.clock.runTicks==6)
    play(rejoined)
    db.budget[10]=0
    world.exit()
    assert(clock.waits==15 and clock.warnings==1)
    db.budget[10]=10
    local late=join(46)
    clock:step(1)
    assert(not late.tag and db.reads==3 and db.changes==1 and db.data["fury-44"].rev==2)
end
return Double
