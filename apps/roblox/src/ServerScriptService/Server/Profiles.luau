local J=require("../Fury/shared/js")
local Store=require("./Store")
local Profiles={}
Profiles.__index=Profiles

-- Moving the place to another universe invalidates the server operator's consent.
function Profiles.open(source,world,types,factory)
    local consent=source:GetAttribute("PrivateTestProfiles")
    local target=source:GetAttribute("TestUniverseId")
    if consent==nil and target==nil then return Store.memory() end
    local granted=consent==true and J.safe(target) and target>0 and target==world.GameId
        and world:GetService("RunService"):IsStudio()
    return setmetatable({
        world=if granted then world else nil,types=types,factory=factory,
        reads=0,writes=0,durable=true,
    },Profiles)
end

-- A yielding request may still be missing from the service's reported budget.
local function request(self,user,writing,run)
    assert(self.world and user>0,"private test profile unavailable")
    if not self.store then
        self.service=self.world:GetService("DataStoreService")
        self.store=self.service:GetDataStore("Fury_Studio_Rehearsal_v1","PrivateTest")
    end
    local service,kinds=self.service,self.types
    assert(service:GetRequestBudgetForRequestType(kinds.StandardRead)>=self.reads+1)
    if writing then
        assert(service:GetRequestBudgetForRequestType(kinds.StandardWrite)>=self.writes+1)
        self.writes+=1
    end
    self.reads+=1
    local ok,value=pcall(run,self.store)
    self.reads-=1
    if writing then self.writes-=1 end
    assert(ok,"private test request failed")
    return value
end

local function owner(user,info)
    if not info then return {user} end
    local ids=info:GetUserIds()
    if #ids==0 then return {user} end
    assert(table.find(ids,user),"profile owner changed")
    return ids
end
function Profiles:read(key,user)
    return request(self,user,false,function(store)
        local options=self.factory.new("DataStoreGetOptions")
        options.UseCache=false
        local record,info=store:GetAsync(key,options)
        if info then
            assert(record~=nil)
            owner(user,info)
        end
        return record
    end)
end
function Profiles:update(key,transform,user)
    return request(self,user,true,function(store)
        return store:UpdateAsync(key,function(current,info)
            assert(current~=nil or info==nil)
            local ids=owner(user,info)
            local nextRecord=transform(current)
            if not nextRecord then return nil end
            return nextRecord,ids,if info then info:GetMetadata() else {}
        end)
    end)
end
return Profiles
