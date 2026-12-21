local J=require("../shared/js")
local sim=require("../shared/game_def").furySim
local Save=require("../shared/games_fury_src_save_save").FURY_SAVE
local title=require("../shared/games_fury_src_ui_selection")
local layout=require("../shared/games_fury_src_controls").furyControls
local Codec=require("../bank/Codec")
local Match=require("./Match")
local Attempt=require("../bank/Attempt")
local Draw=require("../localview/Draw")
local Tickets=require("../localview/Tickets")
local Screens=require("../localview/Screens")
local Deck=require("../localview/Deck")
local Hero=require("../localview/Pony")
local Stage=require("../localview/Stage")
local Lesson=require("../localview/Lesson")
local guide=require("../shared/games_fury_src_ui_moves_cover").coverGuide
local lessons=require("../shared/game_types_footwork")
local award=require("../shared/game_types_lessons")
local Controls=require("./Controls")
local App={}
App.__index=App
App.contact=Controls.contact
App.key=Controls.key
App.release=Controls.release
App.blur=Controls.blur
App.wheel=Controls.wheel

local function fanLines(s,cover)
    if not cover or s.stop<lessons.FAN_STOP or s.pony.hearts<=2 or s.pony.hearts<s.pony.maxHearts then return nil,nil end
    local tip=cover.tip
    local first,second=string.match(tip,"^(.+%.) (.+)$")
    if first then return first,second end
    local gap=string.find(tip," ",math.floor(#tip*0.45),true)
    if not gap then return tip,"" end
    return string.sub(tip,1,gap-1),string.sub(tip,gap+1)
end
local function book(self)
    local route=if self.match then self.match.state else self.save.run
    if J.nilish(route) then
        self.seed,self.stop,self.earned,self.opening,self.debut=nil,nil,0,nil,nil
        return
    end
    if self.seed~=route.seed or self.stop~=route.stop then
        self.seed,self.stop=route.seed,route.stop
        self.earned=lessons.powerCount(route.seed,route.stop)
        self.opening=award.awardAfter(route)
    end
    self.debut=self.opening>0 and award.awardWindow(route)
end
local function page(self,screen,now)
    book(self)
    self.screen=screen
    self.cover=if screen=="pause" then guide(self.match.state) else nil
    self.advice,self.detail=fanLines(self.match and self.match.state,self.cover)
    self.since=now
    self.draw.selected=1
    self.draw.buttons=0
end
local function request(self,kind,data)
    table.insert(self.queue,{kind,data})
end
function App.new(library,pony,clips,pools,showcase)
    local self=setmetatable({
        library=library,pony=pony,clips=clips,pools=pools,queue={},ack=0,
        book=showcase,draw=Draw.new(library,pools),hero=Hero.new(pony,clips),
        lastSent=0,unbanked=false,save=Save.fresh(),round=0,
    },App)
    self.observe=function(state,event,tick)
        local run=self.match
        self.stage:event(state,event,if run then run.save else self.pending.save)
    end
    page(self,"waiting",0)
    return self
end
local function home(self,now)
    self.stage=nil
    self.match=nil
    self.pending=nil
    self.holding=false
    self.studio=nil
    self.mode=nil
    self.intermission=nil
    self.ack=0
    self.progress=nil
    page(self,"title",now)
end
function App:receive(tag,data,now)
    if tag=="ack" and self.match and data[1]==self.match.ticket.id then
        self.ack=math.max(self.ack,data[2])
    elseif tag=="profile" and not self.unbanked then
        self.save=Codec.unpack(data)
        home(self,now)
    elseif tag=="ticket" and self.screen=="starting" then
        local ticket=Codec.unpack(data)
        if ticket.rules~=sim.rules or ticket.content~=self.library.release then
            page(self,"lost",now)
            return
        end
        self.pending=ticket
        page(self,"loading",now)
    elseif tag=="blocked" then
        page(self,"blocked",now)
    elseif tag=="lost" then
        if self.match and self.screen~="returning" then self.match.broken=true
        else page(self,"lost",now) end
    end
end
local function launch(self,mode,now)
    if self.unbanked then
        self.pending={plan=title.planRun(mode,self.save,math.floor(now*1000)),
            rules=sim.rules,content=self.library.release,save=self.save}
        page(self,"loading",now)
    else
        request(self,"start",mode)
        page(self,"starting",now)
    end
end
local function stage(self)
    self.round+=1
    self.stage=Stage.new(self.pony,self.clips,self.pools,self.book and self.book.clips)
    self.stage.free=(self.pending or self.match.ticket).plan.free
end
function App:hold(now)
    local m=self.match
    if not m or m.run.paused or self.screen~="arena" then return end
    m:pause()
    if not m.run.paused then return end
    self.holding=true
    page(self,"loading",now)
end
function App:ready(now)
    if self.screen~="loading" then return end
    if self.holding then
        self.holding=false
        self.match:resume(now)
        page(self,"arena",now)
        return
    end
    if not self.pending then return end
    stage(self)
    self.match=Match.new(self.pending,now,self.observe,self.audio and self.audio.score)
    self.match.broken=self.unbanked
    self.pending=nil
    self.lastSent=now
    page(self,"arena",now)
end
function App:streamFailed(now)
    if self.screen=="loading" then page(self,"stream",now) end
end
local function flush(self,limit)
    local m=self.match
    for _=1,limit do
        local packet=m:send()
        if not packet then break end
        request(self,"input",packet)
    end
end
local function again(self,now)
    local m=self.match
    if not m then return end
    flush(self,8)
    if not m.broken and m.first<=m.run.tick then return end
    local op=Attempt.allowed(m.state)
    if not op then return end
    stage(self)
    local batch=m:restart(now)
    if batch then request(self,"input",batch) end
    page(self,"arena",now)
end
local function leave(self,now)
    if self.unbanked then
        if self.match then
            Attempt.park(self.match)
            self.save=self.match.save
        end
        home(self,now)
        return
    end
    if self.match then
        self.match:pause()
        flush(self,16)
    end
    request(self,"leave")
    page(self,"returning",now)
end
local function clear(self,now)
    if self.intermission and self.studio and not self.studio.preview then
        local preview=if self.reducedMotion then "Play" else "Replay"
        self.studio=Lesson.new(self.stop+1,now,self.book,self.opening,nil,preview)
        page(self,"practice",now)
        return
    end
    self.studio=nil
    self.folio=nil
    if self.intermission then
        self.match:resume(now)
        page(self,self.intermission,now)
        self.intermission=nil
    else page(self,if self.match then "pause" else "title",now) end
end
local function option(self,key,now)
    if key=="back" then clear(self,now)
    elseif key=="quit" then leave(self,now)
    elseif key=="retry" then
        self.unbanked=false
        request(self,"read")
        page(self,"waiting",now)
    elseif key=="offline" then
        self.unbanked=true
        self.save=Save.fresh()
        home(self,now)
    elseif key=="reload" then
        self.reload=true
        if not self.studio then page(self,"loading",now) end
    end
end
local function run(self,key,now)
    local m=self.match
    if key=="pause" and (self.screen=="arena" or self.screen=="pick") then
        m:pause()
        if m.run.paused and not m.deadAt then page(self,"pause",now) end
    elseif self.screen=="pick" then
        local index=string.match(key,"^pick(%d)$")
        if index then m:choose(tonumber(index)) end
        if key=="reroll" and self.draw:find(key) then m:choose() end
    elseif key=="resume" and self.screen=="pause" then
        m:resume(now)
        page(self,if m.state.phase=="pick" then "pick" else "arena",now)
    elseif key=="restart" and (self.screen=="loss" or self.screen=="pause") then again(self,now)
    end
end
function App:command(key,now)
    if Tickets.open(self,key,page,launch,now) then return end
    if key=="back" or key=="quit" or key=="retry" or key=="offline" or key=="reload" then
        option(self,key,now)
    elseif key=="controls" then page(self,key,now)
    elseif key=="details" then
        if not self.debut or (self.screen~="pick" and self.screen~="arena") or self.match.awaiting then return end
        if self.match.state.stop~=self.stop or not award.awardWindow(self.match.state) then return end
        self.match:pause()
        self.intermission=self.screen
        local preview=if self.reducedMotion then "Play" else "Stop"
        self.studio=Lesson.new(self.stop+1,now,self.book,self.opening,nil,preview)
        page(self,"practice",now)
    elseif key=="practice" then
        if self.earned==0 or (self.screen~="title" and self.screen~="pause") then return end
        self.studio=Lesson.new(self.stop,now,self.book,self.earned,self.cover)
        page(self,key,now)
    elseif self.studio then self.studio:command(key,now)
    elseif key=="gear" or key=="records" then
        self.folio=Deck.folio(key,self.save)
        page(self,key,now)
    elseif self.folio then
        self.since=now
        self.folio.index=(self.folio.index+(if key=="next" then 1 else -1))%self.folio.size
    elseif self.match then run(self,key,now) end
end
function App:drain(now,emit)
    local m=self.match
    if m and not m.broken and now-self.lastSent>=0.1 and self.screen~="returning" then
        if m.seq-self.ack<40 then flush(self,4) end
        self.lastSent=now
    end
    for _,message in ipairs(self.queue) do emit(message[1],message[2]) end
    table.clear(self.queue)
end
local function arena(self,d,now,frame)
    local m=self.match
    local s=m.state
    if m.deadAt and now-m.deadAt>0.45 then page(self,"loss",now)
    elseif s.phase=="pick" and self.screen~="pick" then page(self,"pick",now)
    elseif self.screen=="pick" and s.phase~="pick" then page(self,"arena",now) end
    local held=self.stage.held
    table.clear(held)
    for _,key in pairs(m.held) do held[key]=true end
    self.stage:draw(d,s,frame.ctx.renderTime,self.layout)
    if self.screen=="arena" and (m.broken or m.ticket.plan.free) then
        d:words(if m.ticket.plan.free then "Free Play" else "Unbanked",d.w-52,59,90,15,d.rose,91,"small")
    end
    if self.screen~="arena" then d.buttons=0 end
end
function App:paint(now,w,h,device)
    local d=self.draw
    local live=self.screen=="arena" or self.screen=="pick"
    local frame=if live then self.match:frame(now) else nil
    if live then book(self) end
    local power=self.studio~=nil or self.earned>0 or (live and self.match.state.phase=="demolition")
    if d.w~=w or d.h~=h or self.device~=device or self.power~=power then
        self.power=power
        self.device=device
        local geometry=if device=="gamepad" then "mobile" else device
        self.layout=layout({width=w,height=h,safe={left=0,right=0,top=0,bottom=0}},geometry,power)
    end
    d:begin(w,h)
    if live then arena(self,d,now,frame) end
    Screens.draw(self,d,now)
    return d
end
return App
