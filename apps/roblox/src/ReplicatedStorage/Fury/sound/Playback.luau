local Catalog=require("./Catalog")
local wrap=require("../shared/packages_audio_src_music").wrapLoop
local Playback={}
Playback.__index=Playback
local EFFECTS=12

local function dispose(slot)
    slot.connection:Disconnect()
    slot.attack:Destroy()
    slot.release:Destroy()
    slot.sound:Destroy()
    slot.gate:Destroy()
end
local function finish(slot)
    slot.sound:Stop()
    slot.sound.Looped=false
    slot.plan,slot.started,slot.drift,slot.fading=nil,nil,nil,nil
    if slot.closing then dispose(slot) end
end
local function release(slot)
    if slot.fading then return end
    slot.attack:Cancel()
    if slot.gate.Volume==0 or not slot.sound.IsPlaying then
        slot.gate.Volume=0
        finish(slot)
        return
    end
    slot.fading=true
    slot.release:Play()
end

-- A gate per voice keeps the recording's own gain and the two reusable envelopes
-- independent. A fading voice cannot be reassigned before the engine reaches zero.
local function voice(bus,tweens,music)
    local gate=Instance.new("SoundGroup")
    gate.Volume=0
    gate.Parent=bus
    local sound=Instance.new("Sound")
    sound.PlayOnRemove=false
    sound.SoundGroup=gate
    sound.Parent=bus
    local function ramp(seconds,target)
        return tweens:Create(gate,TweenInfo.new(seconds,Enum.EasingStyle.Linear),{Volume=target})
    end
    local slot={
        gate=gate,sound=sound,music=music,
        attack=ramp(if music then 0.06 else 0.005,1),
        release=ramp(if music then 0.09 else 0.022,0),
    }
    slot.connection=slot.release.Completed:Connect(function(status)
        if slot.fading and status==Enum.PlaybackState.Completed then finish(slot) end
    end)
    return slot
end
function Playback.new(bank)
    local tweens=game:GetService("TweenService")
    local self=setmetatable({bank=bank,slots={}},Playback)
    -- Reserve two crossing songs and two retiring tails outside the live effect cap.
    for i=1,EFFECTS+4 do self.slots[i]=voice(bank.bus,tweens,i<=2) end
    return self
end
local function position(plan,at)
    return wrap(plan.offsetS+math.max(0,at-plan.whenS)*plan.rate,plan.loop)
end
local function fire(slot,now,at)
    local s,entry,plan=slot.sound,slot.entry,slot.plan
    if not s.IsLoaded then
        if now>=slot.deadline then
            if plan.loop then entry.state="failed" end
            release(slot)
        end
        return
    end
    if not Catalog.matches(s,entry) then entry.state="failed" release(slot) return end
    local begin=if plan.loop then plan.loop[0] else 0
    s.PlaybackRegionsEnabled=true
    s.PlaybackRegion=NumberRange.new(entry.lead+begin,entry.finish)
    if plan.loop then s.LoopRegion=s.PlaybackRegion end
    s.Looped=plan.loop~=nil
    s.PlaybackSpeed=plan.rate
    s.Volume=(if plan.bus=="music" then 0.4 else 0.52)*plan.gain
    s:Play()
    s.TimePosition=entry.lead+(if plan.loop then position(plan,at) else plan.offsetS)
    slot.started=now
    slot.attack:Play()
end
local function begin(slot,entry,plan,now,at)
    slot.entry,slot.plan,slot.received=entry,plan,now
    slot.deadline=plan.expires or now+1
    if slot.sound.SoundId~=entry.uri then slot.sound.SoundId=entry.uri end
    fire(slot,now,at)
end
local function desired(save,plan)
    if plan.bus=="music" then return save.music end
    return save.effects
end
function Playback:poll(save,now,at)
    for _,slot in ipairs(self.slots) do
        local plan=slot.plan
        if not plan or slot.fading then continue end
        if not desired(save,plan) then
            release(slot)
        elseif not slot.started then
            if not plan.loop and (now>=slot.deadline or at-plan.whenS>0.08) then release(slot)
            else fire(slot,now,at) end
        elseif not slot.sound.IsPlaying then
            if plan.loop then slot.entry.state="failed" end
            release(slot)
        elseif not plan.loop and now-slot.started>slot.entry.finish/plan.rate+0.5 then
            release(slot)
        end
    end
end
local function available(self,plan,entry,now)
    local free,lowest,oldest
    local total,count=0,0
    for i=3,#self.slots do
        local slot=self.slots[i]
        if not slot.plan then
            if not free or slot.entry==entry then free=slot end
        elseif not slot.fading then
            total+=1
            if slot.plan.key==plan.key then return nil end
            if not lowest or slot.plan.priority<lowest.plan.priority then lowest=slot end
            if slot.plan.cue==plan.cue then
                if plan.gapS and now-slot.received<plan.gapS then return nil end
                count+=1
                if not oldest or slot.received<oldest.received then oldest=slot end
            end
        end
    end
    if not free then return nil end
    if plan.max and count>=plan.max then return free,oldest end
    if total<EFFECTS then return free end
    if lowest and lowest.plan.priority<plan.priority then return free,lowest end
    return nil
end
function Playback:effect(plan,save,now,at)
    local entry=self.bank.entries[plan.sound]
    if not entry or entry.state=="failed" or not desired(save,plan) then return true end
    if entry.state~="ready" then
        self.bank:want(plan.sound,5)
        return false
    end
    local slot,replace=available(self,plan,entry,now)
    if slot then
        begin(slot,entry,plan,now,at)
        if slot.plan and replace then
            if slot.started then release(replace) else release(slot) end
        end
    end
    return true
end
local function drifting(slot,now,at,stall)
    if not slot.started then return false end
    local plan=slot.plan
    local length=plan.loop[1]-plan.loop[0]
    local delta=(slot.sound.TimePosition-slot.entry.lead-position(plan,at))%length
    if math.min(delta,length-delta)<0.06 then
        slot.drift=nil
        if now-slot.started>=0.25 then slot.correction=nil end
        return false
    end
    if stall then return true end
    slot.drift=slot.drift or now
    return now-slot.drift>=0.25
end
function Playback:follow(plan,now,at,stall)
    local active,free,retiring
    for i=1,2 do
        local slot=self.slots[i]
        if not slot.plan then free=slot
        elseif not slot.fading then active=slot
        elseif plan and plan.sound==slot.plan.sound then retiring=true end
    end
    -- An immediate unmute must not layer an opening over its own fading tail.
    if not active and retiring then return end
    local entry=plan and self.bank.entries[plan.sound]
    if entry then self.bank:want(plan.sound,10) end
    if plan and plan.whenS>at then
        if active and plan.whenS-at<=0.09 then release(active) end
        return
    end
    if not entry or entry.state=="failed" then
        if active then release(active) end
        return
    end
    if active and active.plan==plan then
        if not drifting(active,now,at,stall) then return end
        -- A stalled runner needs an immediate seek. A voice that could not
        -- advance even after its corrective seek must never restart forever.
        if active.correction and not stall then
            entry.state="failed"
            release(active)
            return
        end
        plan.corrected=true
    else
        plan.corrected=nil
    end
    if active then release(active) end
    if entry.state=="ready" and free then
        free.correction=plan.corrected
        begin(free,entry,plan,now,at)
    end
end
function Playback:stop()
    for _,slot in ipairs(self.slots) do if slot.plan then release(slot) end end
end
function Playback:destroy()
    for _,slot in ipairs(self.slots) do
        slot.closing=true
        if slot.plan then release(slot) else dispose(slot) end
    end
end
return Playback
