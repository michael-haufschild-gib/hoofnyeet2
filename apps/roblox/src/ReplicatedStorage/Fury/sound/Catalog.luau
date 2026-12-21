local J=require("../shared/js")
local Catalog={}
Catalog.__index=Catalog

local function positive(n) return J.safe(n) and n>0 end
local function padding(n) return J.finite(n) and n>=0 and n<=0.5 end

-- The entire approval list belongs to one test universe and one measured release.
-- Reject ambiguous lists before constructing a source or asking the device to load.
function Catalog.approved(folder,library)
    if not folder or not positive(game.GameId) or folder:GetAttribute("UniverseId")~=game.GameId
        or folder:GetAttribute("Release")~=library.release then return nil end
    local entries,ids={},{}
    for _,node in ipairs(folder:GetChildren()) do
        local key,id=node.Name,node:GetAttribute("AssetId")
        local spec=library.score[key]
        local lead,tail=node:GetAttribute("Lead"),node:GetAttribute("Tail")
        if not spec or entries[key] or not positive(id) or ids[id] or not positive(node:GetAttribute("Revision"))
            or not padding(lead) or not padding(tail) or not spec[4] or spec[4]~=node:GetAttribute("Digest") then
            return nil
        end
        ids[id]=true
        entries[key]={id=id,lead=lead,finish=lead+spec[1],length=lead+spec[1]+tail}
    end
    if not next(entries) then return nil end
    for _,entry in pairs(entries) do
        entry.uri=Content.fromAssetId(entry.id).Uri
        if not entry.uri or entry.uri=="" then return nil end
    end
    return entries
end
function Catalog.matches(sound,entry)
    return sound.IsLoaded and sound.SoundId==entry.uri and sound.TimeLength+0.001>=entry.finish
        and math.abs(sound.TimeLength-entry.length)<=0.02
end
function Catalog.new(entries)
    local self=setmetatable({
        entries=entries,waiting={},loaders={},
        provider=game:GetService("ContentProvider"),bus=game:GetService("SoundService"),
    },Catalog)
    for i=1,4 do
        local sound=Instance.new("Sound")
        sound.Volume=0
        sound.PlayOnRemove=false
        sound.Parent=self.bus
        self.loaders[i]={sound=sound}
    end
    return self
end
function Catalog:want(key,rank)
    local entry=self.entries[key]
    if not entry or entry.state then return end
    if not entry.rank then table.insert(self.waiting,entry) end
    entry.rank=math.max(entry.rank or 0,rank)
end
local function nextEntry(self)
    local index=1
    for i=2,#self.waiting do
        if self.waiting[i].rank>self.waiting[index].rank then index=i end
    end
    return table.remove(self.waiting,index)
end
local function fetch(self,slot,entry)
    if self.closed or slot.entry~=entry then return end
    local function preload()
        slot.sound.SoundId=entry.uri
        self.provider:PreloadAsync({slot.sound},function(_,status)
            if status~=Enum.AssetFetchStatus.Success then entry.failed=true end
        end)
    end
    local ok=pcall(preload)
    if not self.closed and slot.entry==entry then
        entry.failed=not ok or entry.failed
        entry.received=true
    end
end
local function finish(self,slot,now)
    local entry=slot.entry
    if entry.failed or now>=slot.deadline then
        entry.state="failed"
    elseif entry.received and slot.sound.IsLoaded then
        entry.state=if Catalog.matches(slot.sound,entry) then "ready" else "failed"
        if entry.state=="ready" then self.ready=true end
    else return end
    slot.entry=nil
end
-- Deferred requests never yield the render or heartbeat listener. A late fetch
-- cannot validate the next recording assigned to the same loader.
function Catalog:step(now)
    for _,slot in ipairs(self.loaders) do
        if slot.entry then finish(self,slot,now) end
        if not slot.entry and #self.waiting>0 then
            local entry=nextEntry(self)
            entry.state="loading"
            slot.entry=entry
            slot.deadline=now+5
            task.defer(fetch,self,slot,entry)
        end
    end
end
function Catalog:destroy()
    self.closed=true
    for _,slot in ipairs(self.loaders) do slot.sound:Destroy() end
end
return Catalog
