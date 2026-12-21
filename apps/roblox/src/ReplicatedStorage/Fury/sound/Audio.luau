local Catalog=require("./Catalog")
local Playback=require("./Playback")
local Score=require("./Score")
local J=require("../shared/js")
local realms=require("../shared/game_content_realms")
local chart=require("../shared/game_chart_music")
local props=require("../shared/games_fury_src_audio_foley").FOOTWORK_FOLEY
local path=realms.standardRoute()
local common={"kick","plush-swing","warning","gumboot","lose","boneclatter","fury-bell",
    "rebound","splat","squish","coin","ring","boing","explosion","crowd","wind","equip"}
local Audio={}
Audio.__index=Audio

function Audio.open(folder,library)
    local entries=Catalog.approved(folder,library)
    if not entries then return nil end
    local bank=Catalog.new(entries)
    return setmetatable({bank=bank,player=Playback.new(bank),score=Score.new(),focused=true},Audio)
end
local function warm(self,app,s)
    local bank=self.bank
    local plan=app.pending and app.pending.plan
    local resume=if plan then plan.resume else app.save.run
    local stop=if s then s.stop elseif not J.nilish(resume) then resume.stop else 0
    local route=if s then s.route else path
    if app.save.music then
        if not s and not plan then bank:want(chart.TITLE_TRACK,10) end
        bank:want(realms.realmAt(route,stop).music,8)
        bank:want(chart.bossTrack(stop),6)
        if s and (s.phase=="boss" or s.phase=="clear" or s.phase=="pick" or s.phase=="travel") then
            bank:want(realms.realmAt(route,stop+1).music,6)
            bank:want(chart.bossTrack(stop+1),4)
        end
        bank:want("win",2)
        if s and s.phase=="demolition" then bank:want("lose",2) end
    end
    if not app.save.effects then return end
    if not self.warmed then
        self.warmed=true
        for _,key in ipairs(common) do bank:want(key,4) end
    end
    if app.studio and self.prepared~=app.studio.figure then
        self.prepared=app.studio.figure
        for _,spot in J.iter(props[self.prepared.code]) do bank:want(spot.sound,5) end
    end
    if s and not self.field then
        self.field=true
        for id in pairs(bank.entries) do
            if not chart.TRACKS[id] and id~="win" then bank:want(id,1) end
        end
    end
end
local function discard(self)
    if self.owner then self.player:stop() end
    self.owner,self.title=nil,nil
    table.clear(self.score.queue)
end
function Audio:focus(active)
    self.focused=active
    if not active then discard(self) end
end
local function urgent(a,b)
    if a.priority~=b.priority then return a.priority>b.priority end
    return a.whenS<b.whenS
end
local function notes(self,save,now,at)
    local queue=self.score.queue
    if #queue>1 then table.sort(queue,urgent) end
    local kept=0
    for _,plan in ipairs(queue) do
        plan.expires=plan.expires or now+0.08
        if now<plan.expires and at-plan.whenS<=0.08 and not self.player:effect(plan,save,now,at) then
            kept+=1
            queue[kept]=plan
        end
    end
    for i=#queue,kept+1,-1 do queue[i]=nil end
end
local function stage(app,m)
    if m then
        if app.screen~="arena" and app.screen~="pick" and app.screen~="loss" then return nil end
        if m.run.paused and not m.deadAt then return nil end
        return "fight"
    end
    if app.screen=="title" or app.screen=="gear" or app.screen=="records" or app.screen=="controls" then
        return "title"
    end
    return nil
end
-- Heartbeat plays only what the latest rendered batch actually earned. The sound
-- clock is an observation of the runner and never an input to its rate or judgement.
function Audio:step(app,now)
    if self.closed then return end
    if not self.focused or app.screen=="waiting" then discard(self) return end
    local m=app.match
    if not m then self.score.state=nil end
    warm(self,app,m and m.state)
    self.bank:step(now)
    local lesson=app.studio
    if lesson and (lesson.playback=="playing" or lesson.preview=="Stop") and lesson.first then
        if lesson.frozen then discard(self) return end
        local age=now-lesson.first
        if self.owner~=lesson or age<self.score.last then discard(self) self.owner=lesson end
        self.score:lesson(lesson,age)
        self.player:poll(app.save,now,age)
        notes(self,app.save,now,age)
        return
    end
    self.score.reel,self.score.parts=nil,nil
    local scene=stage(app,m)
    if not scene then discard(self) return end
    local owner=if scene=="title" then scene else self.score.epoch
    if self.owner~=owner then self.player:stop() self.owner=owner end
    local song,stall,at
    if scene=="title" then
        self.title=self.title or Score.song(chart.TITLE_TRACK,1,now,0.72)
        song,at=self.title,now
    else
        self.title=nil
        at=m.renderS or m.state.time
        if not m.run.paused then at+=math.clamp(now-m.now,0,1/30) end
        song,stall=self.score.songPlan,m.rebased
        m.rebased=false
    end
    self.player:poll(app.save,now,at)
    self.player:follow(if app.save.music then song else nil,now,at,stall)
    if scene=="fight" then notes(self,app.save,now,at) end
end
function Audio:destroy()
    if self.closed then return end
    self.closed=true
    self.player:destroy()
    self.bank:destroy()
end
return Audio
