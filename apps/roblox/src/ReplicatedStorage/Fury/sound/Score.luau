local J=require("../shared/js")
local stream=require("../shared/core_random").stream
local Cues=require("../shared/games_fury_src_audio_cues").FURY_CUES
local tracks=require("../shared/games_fury_src_audio_music").FURY_TRACKS
local stings=require("../shared/games_fury_src_content_finish").KNOCKOUT_CUES
local workshop=require("../shared/games_fury_src_audio_demolition").soundDemolition
local panel=require("../shared/games_fury_src_view_demolition_stage").BREAK
local hoofNote=require("../shared/games_fury_src_view_director").hoofNote
local demo=require("../shared/game_demolition")
local seconds=require("../shared/game_tuning").STEP
local realms=require("../shared/game_content_realms")
local chart=require("../shared/game_chart_music")
local planMusic=require("../shared/packages_audio_src_music").planMusic
local planCue=require("../shared/packages_audio_src_plan").planCue
local Acts=require("./Acts")
local Score={}
Score.__index=Score

local function identity(time) return time end
function Score.song(id,rate,zero,gain)
    local track=tracks[id]
    -- The operator measured the Roblox transcode. Plan in gapless seconds and
    -- apply its lead once, when seeking the local voice.
    local plan=planMusic(track,{
        rate=rate,zeroS=zero,nowS=zero,decodedS=track.samples/track.rate,device=identity,
    })
    plan.gain=gain or 1
    return plan
end
local function push(self,plan)
    local rows=self.queue
    -- A command can earn the same splash as a regular kill on this exact tick.
    for index,row in ipairs(rows) do
        if row.sound==plan.sound and math.abs(row.whenS-plan.whenS)<1e-8 then
            if plan.priority>row.priority then rows[index]=plan end
            return
        end
    end
    if #rows>=32 then
        local lowest=1
        for i=2,#rows do if rows[i].priority<rows[lowest].priority then lowest=i end end
        if rows[lowest].priority>plan.priority then return end
        table.remove(rows,lowest)
    end
    table.insert(rows,plan)
end
local function sound(self,name,event,rule)
    if self.issued[name]==self.tickId then return end
    local place=self.place
    place.cue=name
    place.key=name.."/"..self.tickId
    place.whenS=self.time
    local plan=planCue(rule or Cues.named[name],event,self.state,place,self.rng)
    if J.nilish(plan) then return end
    self.issued[name]=self.tickId
    push(self,plan)
end
function Score.new()
    local self=setmetatable({epoch=0,queue={},issued={},place={},acts={}},Score)
    self.shop={play=function(cue) sound(self,cue) end}
    return self
end
function Score:lesson(lesson,age)
    Acts.lesson(self,lesson,age,push)
end
local function kill(ev,n)
    if ev.kind=="boss" then return "boss-boom" end
    if ev.kind=="tank" then return "kill-tank" end
    if ev.kind=="pinata" then return "kill-pinata" end
    if ev.kind=="shot" then return if ev.actor=="bouquet" then "kill-bouquet" else "kill-shot" end
    return if n%2==0 then "kill-splat" else "kill-squish"
end
local function event(self,ev,events)
    local kind=ev.type
    local rule=Cues.on[kind]
    if rule then sound(self,kind,ev,rule)
    elseif kind=="music" then
        self.songPlan=if J.nilish(ev.track) then nil else Score.song(ev.track,ev.rate,ev.zero)
    elseif kind=="kick" then
        sound(self,if ev.grade=="whiff" then "whiff" else hoofNote(ev,events))
        if ev.demolition and ev.demolition.reaction=="break" then
            sound(self,panel[self.state.demolition.target])
        end
    elseif kind=="kill" then sound(self,kill(ev,self.state.tally.kills))
    elseif kind=="clang" and not ev.side then sound(self,"clang")
    elseif kind=="hurt" or kind=="blast" then sound(self,kind)
    elseif kind=="coins" then sound(self,if ev.n<3 then "coins-few" else "coins-some")
    elseif kind=="super" then sound(self,"super-wood")
    elseif kind=="proc" and Cues.named["proc-"..ev.perk] then sound(self,"proc-"..ev.perk)
    elseif kind=="rampage" and ev.on then sound(self,"rampage-ignite")
    elseif kind=="phase" and ev.phase=="travel" then sound(self,"travel")
    elseif kind=="reroll" then sound(self,if ev.paid then "reroll-paid" else "reroll-broke") end
end
local prize={
    [math.round(stings.breakup/seconds)]="clear",
    [math.round(stings.bell/seconds)]="last-bell",
    [math.round(stings.crowd/seconds)]="boss-cheer",
    [math.round(stings.hat/seconds)]="new-hat",
}
local function boundary(self,s,events)
    self.epoch+=1
    self.songPlan=nil
    table.clear(self.queue)
    table.clear(self.issued)
    table.clear(self.acts)
    if s.phase=="dead" then sound(self,"death")
    elseif s.phase=="clear" then
        self.hat=false
        for _,ev in J.iter(events) do
            if ev.type=="kill" and ev.kind=="boss" then sound(self,"boss-boom") end
            if ev.type=="rank" then self.hat=not J.nilish(ev.hat) end
        end
    elseif s.phase=="demolition" then
        local id=realms.realmAt(s.route,s.stop).music
        self.songPlan=Score.song(id,0.9,s.since-16*chart.trackBeat(id,0.9),0.56)
    end
end
local cuts={intro=true,demolition=true,dead=true,clear=true}
-- The runner can cross several ticks before a render. Consume every interval once
-- using that tick's survivors. No future arrival survives an intervening kill.
function Score:tick(tick,events,s)
    if tick==self.tickId and s==self.state then return end
    local from=if tick==0 then -seconds else self.time
    self.state,self.tickId,self.time=s,tick,s.time
    if tick==0 then self.rng=stream(s.seed,"fury:audio") end
    if tick==0 or (self.phase~=s.phase and cuts[s.phase]) then boundary(self,s,events) end
    self.phase=s.phase
    if s.phase=="dead" then return end
    if s.phase=="clear" then
        local cue=prize[math.round((s.time-s.since)/seconds)]
        if cue and (cue~="new-hat" or self.hat) then sound(self,cue) end
        return
    end
    for i,ev in J.iter(events) do
        if ev.footwork then Acts.read(self.acts,ev,events,i,s.time) end
        event(self,ev,events)
    end
    Acts.tick(self.acts,s.time,push,self)
    if s.phase=="demolition" then
        local elapsed=s.step-s.levelStep
        workshop(self.shop,elapsed,demo.workshopTick(elapsed)-s.demolition.ticks,demo.demolitionResult(s.demolition))
    elseif s.phase=="wave" or s.phase=="boss" or (s.goTick and tick<=s.goTick) then
        for _,note in J.iter(Cues.ahead(s,from,s.time)) do sound(self,note.cue) end
    end
end
return Score
