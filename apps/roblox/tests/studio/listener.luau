-- These are table indices inside a local service double. No Roblox ID is supplied.
local Listener={}
Listener.__index=Listener
local function folder(attrs)
    function attrs:GetAttribute(name) return self[name] end
    function attrs:GetChildren() return self.children end
    return attrs
end
function Listener:approve(name,lead)
    local score=assert(self.lib.score[name],name)
    local rows=self.config.children
    local row=folder({Name=name,AssetId=#rows+1,Revision=1,Digest=score[4],Lead=lead or 0,Tail=0.01})
    local uri="test/"..row.AssetId
    self.names[uri]=name
    self.length[uri]=row.Lead+score[1]+row.Tail
    table.insert(rows,row)
    return row
end
local function speaker(self)
    local voice={IsPlaying=false,Volume=0,TimePosition=0}
    local id=""
    function voice:Play()
        assert(not self.gone and self.IsLoaded and not self.IsPlaying)
        assert(self.SoundGroup.Volume==0 and self.PlayOnRemove==false)
        self.IsPlaying=true
    end
    local play=voice.Play
    function voice.Play(v)
        play(v)
        table.insert(self.starts,{name=self.names[id],voice=v,time=self.now,rate=v.PlaybackSpeed,loop=v.Looped})
    end
    function voice:Stop()
        assert(not self.IsPlaying or self.SoundGroup.Volume==0,"audible cut")
        self.IsPlaying=false
        self.TimePosition=0
    end
    function voice:Destroy()
        assert(not self.IsPlaying and not self.gone)
        self.gone=true
    end
    table.insert(self.speakers,voice)
    return setmetatable(voice,{
        __index=function(_,key) if key=="SoundId" then return id end end,
        __newindex=function(v,key,value)
            if key~="SoundId" then rawset(v,key,value) return end
            assert(not v.IsPlaying,"rebound a live source")
            assert(value=="" or self.names[value])
            id=value
            v.IsLoaded=self.loaded[value]==true and self.fail[self.names[value]]~="cold"
            v.TimeLength=if v.IsLoaded then self.length[value] else 0
        end,
    })
end
local function tween(self,group,info,goal)
    local t={group=group,span=info.Time,level=goal.Volume,Completed=self.signal()}
    function t:Play() self.from=self.group.Volume self.elapsed=0 end
    function t:Cancel() self.elapsed=nil end
    function t:Destroy() self.elapsed=nil self.gone=true end
    table.insert(self.tweens,t)
    return t
end
function Listener:advance(dt)
    self.now+=dt
    local tasks=self.tasks
    self.tasks={}
    for _,job in ipairs(tasks) do job() end
    for _,voice in ipairs(self.speakers) do
        if not voice.IsPlaying then continue end
        local region=voice.PlaybackRegion
        assert(voice.PlaybackRegionsEnabled and region.Max<=voice.TimeLength+0.001)
        if self.fail[self.names[voice.SoundId]]~="stuck" then
            voice.TimePosition+=dt*voice.PlaybackSpeed
        end
        if voice.TimePosition>=region.Max then
            if voice.Looped then
                assert(voice.LoopRegion.Min==region.Min and voice.LoopRegion.Max==region.Max)
                voice.TimePosition=region.Min+(voice.TimePosition-region.Min)%(region.Max-region.Min)
            else voice.IsPlaying=false end
        end
    end
    for _,t in ipairs(self.tweens) do
        if t.elapsed then
            t.elapsed+=dt
            t.group.Volume=t.from+(t.level-t.from)*math.min(1,t.elapsed/t.span)
            if t.elapsed>=t.span then
                t.elapsed=nil
                t.group.Volume=t.level
                t.Completed:fire("Completed")
            end
        end
    end
end
function Listener:count(name)
    local n=0
    for _,start in ipairs(self.starts) do if start.name==name then n+=1 end end
    return n
end
function Listener:latest(name)
    for i=#self.starts,1,-1 do
        if self.starts[i].name==name then return self.starts[i] end
    end
    error("missing "..name)
end
function Listener:quiet()
    for _,v in ipairs(self.speakers) do assert(not v.IsPlaying,self.names[v.SoundId]) end
end
function Listener:closed()
    self:advance(0.6)
    self:quiet()
    for _,v in ipairs(self.speakers) do assert(v.gone,"leaked source") end
    for _,group in ipairs(self.groups) do assert(group.gone,"leaked sound group") end
    for _,t in ipairs(self.tweens) do assert(t.gone,"leaked gain tween") end
end
function Listener.install(studio,signal,library)
    local d=setmetatable({
        now=0,starts={},speakers={},groups={},tweens={},tasks={},loaded={},names={},length={},
        fail={},requests={},lib=library,signal=signal,contacts=0,delayed={},
        config=folder({UniverseId=1,Release=library.release,children={}}),
    },Listener)
    local service={RunService={Heartbeat=signal(),PreRender=signal(),IsStudio=function() return true end},
        SoundService={},ContentProvider={},TweenService={}}
    function service.ContentProvider:PreloadAsync(items,report)
        local v=items[1]
        local name=d.names[v.SoundId]
        assert(name and #items==1 and not v.IsPlaying)
        d.requests[name]=(d.requests[name] or 0)+1
        if d.fail[name]=="error" then error("permission denied") end
        if d.fail[name]=="hang" then
            d.delayed[name]=coroutine.running()
            coroutine.yield()
        end
        local ok=d.fail[name]~="missing"
        v.IsLoaded=ok
        v.TimeLength=d.length[v.SoundId]+(if d.fail[name]=="wrong" then 0.4 else 0)
        d.loaded[v.SoundId]=ok
        report(v.SoundId,if ok then "Success" else "Failure")
    end
    function service.TweenService:Create(group,info,goal) return tween(d,group,info,goal) end
    local original=studio.game
    d.services=service
    studio.game={GameId=1,GetService=function(_,id)
        if id=="SoundService" or id=="ContentProvider" or id=="TweenService" then d.contacts+=1 end
        return service[id] or original:GetService(id)
    end}
    local create=studio.Instance.new
    studio.Instance={new=function(kind)
        if kind=="Sound" then return speaker(d) end
        if kind=="SoundGroup" then
            local g={Volume=1,Destroy=function(group) group.gone=true end}
            table.insert(d.groups,g)
            return g
        end
        return create(kind)
    end}
    studio.task={defer=function(fn,...)
        local args={...}
        table.insert(d.tasks,function()
            local job=coroutine.create(fn)
            local ok,problem=coroutine.resume(job,table.unpack(args))
            assert(ok,problem)
        end)
    end}
    studio.os={clock=function() return d.now end}
    studio.TweenInfo={new=function(t) return {Time=t} end}
    studio.NumberRange={new=function(a,b) return {Min=a,Max=b} end}
    studio.Content.fromAssetId=function(n) return {Uri="test/"..n} end
    studio.Enum.AssetFetchStatus={Success="Success"}
    studio.Enum.EasingStyle={Linear=1}
    studio.Enum.PlaybackState={Completed="Completed"}
    return d
end
return Listener
