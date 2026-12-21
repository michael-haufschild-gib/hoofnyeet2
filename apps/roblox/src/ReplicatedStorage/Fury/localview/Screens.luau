local bill=require("../shared/games_fury_src_content_footwork").FOOTWORK_BILL
local J=require("../shared/js")
local specialCost=require("../shared/game_types_special").specialCost
local Stage=require("./Stage")
local Deck=require("./Deck")
local Attempt=require("../bank/Attempt")
local Guide=require("../shared/games_fury_src_ui_fury-title")
local Selection=require("../shared/games_fury_src_ui_selection")
local Power=require("../shared/game_types_footwork")
local Tickets=require("./Tickets")
local Screens={}
local function landscape(d)
    return d.w>d.h*1.14
end
local function title(self,d,t)
    local save=self.save
    local resume=not J.nilish(Guide.continueAt(save.run))
    local wide=landscape(d)
    local w=math.min(d.w*(if wide then 0.454 else 0.93),496)
    local h=math.min(d.h*(if wide then 0.89 else 0.52),408)
    local x=d.w*(if wide then 0.735 else 0.5)
    local y=if wide then d.h/2 else d.h-h/2-11
    local crest=if wide then d.h else y-h*0.5
    local center=if wide then d.w*0.253 else x
    local mark=math.min(crest*0.58,center*1.25)
    local floor=crest-8
    Stage.backdrop(d,"w/1",t,d.h,floor,1)
    if self.insignia==false then
        d:words("HOOF & YEET",center,mark*0.52,center*1.7,mark*0.33,d.gold,72,nil,-4)
    else
        d:art("logo",center,mark*0.52,mark*512/394,mark,72,-4)
    end
    local k=math.min(crest/650,center/201,1.1)
    self.hero:pose(d,"breathe",(t-self.since)*120,-1,center,floor,k,74,"grin")
    d:box(x,y,w,h,d.ink,100,0.975)
    d:words("BEST  "..save.best.."     ·     "..save.bestCombo.." COMBO",x,y-h*0.422,w-12,
        math.min(22,h*0.078),d.gold,102)
    local tall=h*(if resume then 0.196 else 0.266)
    local caption=if resume then "Continue   ·   Level "..(save.run.stop+1) else "Start kicking"
    d:button(if resume then "continue" else "new",caption,x,y-h*(if resume then 0.276 else 0.239),w-14,tall,d.gold,103)
    local function pair(row,a,b,c,e,color)
        local line=y+(if resume then (row-1.49)*h*0.171 else (row-0.915)*h*0.216)
        d:button(a,b,x-w*0.243,line,w*0.468,h*0.159,color,103)
        d:button(c,e,x+w*0.243,line,w*0.468,h*0.159,color,103)
    end
    pair(1,if resume then "new" else "controls",if resume then "New run" else "Controls","free","Free Play",d.mint)
    pair(2,"gear","Gear","records","Rap sheet",d.cream)
    if resume and self.earned>0 then
        pair(3,"practice","Moves","controls","Controls",d.rose)
    elseif resume then
        d:button("controls","Controls",x,y+h*0.258,w-14,h*0.159,d.rose,103)
    end
    local status=if self.unbanked then "Unbanked" else "Session save"
    local audio=if self.audio and self.audio.bank.ready and (save.music or save.effects) then "Local audio" else "No audio"
    d:words(status.."   ·   "..audio,x,y+h*0.412,w-14,math.min(h*0.063,20),d.cream,106,"small")
end
local function panel(d)
    local x=d.w/2
    local y=d.h/2
    local w=math.min(480,d.w-16)
    local h=math.min(554,d.h-12)
    d:box(x,y,d.w,d.h,d.ink,95,0.572)
    d:box(x,y,w,h,d.gold,96)
    d:box(x,y,w-7,h-7,d.ink,97)
    return x,y,w,h
end
local function pause(self,d,t)
    local s=self.match.state
    local free=self.match.ticket.plan.free
    local x,y,w,h=panel(d)
    local short=self.advice and h<260
    local height=if short then 0.076 else 0.083
    local heading=y-h*(if short then 0.434 else 0.423)
    d:words(if free then "FREE PLAY · PAUSED" else "PAUSED",x,heading,w-16,h*height,d.gold,99,nil,if short then 0 else -2)
    local scale=h/(if self.advice then 1820 else 1081)
    if free then
        local height=math.clamp(h*0.118,31,55)
        Deck.splits(d,s,x,y-h*0.132-height,w,height,108,w*0.338)
        scale=math.min(scale,w/1230)
    end
    self.hero:pose(d,"breathe",(t-self.since)*120,-1,x,y-h*0.15,scale,100,"smirk")
    if self.advice then
        local size=math.clamp(h*0.054,if free then 12 else 14,21)
        local first=y-h*(if free then 0.354 else 0.342)
        local spacing=math.max(h*0.058,size+1)
        d:words(self.advice,x,first,w-26,size,d.mint,108,"small")
        d:words(self.detail,x,first+spacing,w-26,size,d.cream,108,"small")
    end
    local function row(key,label,n,face)
        d:button(key,label,x,y+h*n,w-32,math.min(66,h*0.138),face,109)
    end
    row("resume","Resume",-0.061,d.gold)
    if Attempt.allowed(s) then row("restart","Restart level",0.092,d.rose) end
    if self.earned==0 then
        row("controls","Controls",0.245,d.mint)
        row("quit","Title",0.399,d.plum)
        return
    end
    local half=(w-46)/2
    local note=self.cover and self.cover.rows[self.cover.at].label
    d:button("practice","Moves",x-w*0.239,y+h*0.245,half,h*0.136,d.mint,109,note)
    d:button("controls","Controls",x+w*0.239,y+h*0.245,half,h*0.136,d.mint,109)
    row("quit","Title",0.399,d.plum)
end
local function loss(self,d,t)
    local run=self.match
    local s=run.state
    local x,y,w,h=panel(d)
    d:words((if run.ticket.plan.free then "FREE PLAY · LEVEL " else "LEVEL ")..(s.stop+1),x,y-h*0.42,w-34,h*0.082,d.rose,108,nil,-4)
    self.hero:pose(d,"exhausted",(t-run.deadAt)*120,-1,x-w*0.277,y-h*0.102,math.min(w/1024,h/1000),99)
    local center=x+w*0.175
    d:words(s.tally.score.." points",center,y-h*0.23,w*0.575,h*0.104,d.gold,108)
    d:words(s.tally.bestCombo.." combo    ·    "..s.tally.kills.." yeeted",center,y-h*0.128,w*0.575,h*0.056,d.cream,108)
    if run.broken then d:words("Unbanked",center,y-h*0.054,w*0.575,h*0.049,d.rose,108,"small") end
    local band=math.clamp(h*0.118,31,56)
    Deck.splits(d,s,x,y+h*0.161-band,w-22,band,108)
    d:button("restart","Again",x,y+h*0.265,w-28,h*0.146,d.gold,109)
    d:button("quit","Title",x,y+h*0.412,w-28,h*0.119,d.cream,109)
end
local hints={
    "HOOF  ←    A    ·    Left shoulder",
    "YEET  →    D    ·    Right shoulder",
    "SPECIAL  ↑    W    ·    Bottom button",
    "POWER  ↓    S / Scroll    ·    Left trigger",
    "Land %d kicks. Press SPECIAL when gold.",
    "Click left / right to kick. Middle fires SPECIAL.",
    "Pairs together. Next tap within 350 ms.",
    "P or Start to pause. D-pad to move in menus.",
}
local thumbs={
    "HOOF kicks left.",
    "YEET kicks right.",
    "SPECIAL hits both sides.",
    "POWER links moves.",
    "Land %d kicks. Tap SPECIAL when gold.",
    "Press POWER and SPECIAL to keep your charge.",
    "Tap stacked buttons together.",
    "Tap II to pause.",
}
local function instructions(self,d)
    local mode=self.mode
    local stop=if mode then Selection.startStop(mode) else self.stop or 0
    local full=Power.powerAvailable(stop)
    local touch=self.device=="mobile"
    local x,y,w,h=panel(d)
    d:words("CONTROLS",x,y-h*0.417,w-30,h*0.09,d.gold,99,nil,-3)
    local slot=0
    local labels=if touch then thumbs else hints
    for i,hint in ipairs(labels) do
        if not full and (i==4 or i==7 or (touch and i==6)) then continue end
        if i==5 then hint=string.format(hint,specialCost(stop)) end
        slot+=1
        local row=if full then -0.397+slot*0.087 else -0.415+slot*0.119
        d:words(hint,x,y+h*row,w-32,h*0.052,if i<5 then d.mint else d.cream,105,"small")
    end
    if mode then
        local warn=if type(mode)=="table" then "Free Play" elseif not J.nilish(Guide.continueAt(self.save.run)) then "Replaces level "..(self.save.run.stop+1) else nil
        d:button("back","Back",x-w*0.296,y+h*0.401,w*0.32,h*0.148,d.cream,110)
        d:button("go","Play level "..(stop+1),x+w*0.172,y+h*0.401,w*0.585,h*0.148,d.gold,110,warn)
    else d:button("back","Back",x,y+h*0.411,w-35,h*0.136,d.gold,110) end
end
local labels={
    blocked="Save unavailable",stream="Art unavailable",
    starting="Preparing your run",loading="Opening the arena",waiting="Opening save",
    returning="Checking progress",lost="Run not verified",
}
local function waiting(self,d,t)
    local state=self.screen
    local x,y,w,h=panel(d)
    d:words(labels[state],x,y-h*0.37,w-22,h*0.083,d.gold,99,nil,-3)
    self.hero:pose(d,"breathe",(t-self.since)*120,-1,x,y+h*0.024,h/728,99,"wink")
    local function action(k,word,dy,fill)
        d:button(k,word,x,y+h*dy,w-32,h*0.143,fill,110)
    end
    if state=="blocked" or state=="lost" then
        action("retry","Retry save",0.187,d.mint)
        action("offline","Play unbanked",0.363,d.rose)
    elseif state=="stream" then
        action("reload","Retry artwork",0.187,d.gold)
        action("quit","Title",0.363,d.cream)
    elseif state=="loading" then
        d:words(self.progress or "Preparing pictures",x,y+h*0.18,w-30,h*0.048,d.cream,110,"small")
        action("quit","Cancel",0.357,d.rose)
    end
end
function Screens.draw(self,d,t)
    local page=self.screen
    if page=="title" then title(self,d,t)
    elseif page=="gear" or page=="records" then Deck.book(self,d,t)
    elseif page=="practice" then self.studio:draw(d,self.layout,t,self.hero,self.device)
    elseif page=="controls" or page=="guide" then instructions(self,d)
    elseif page=="new" or page=="free" then Tickets.draw(self,d,panel(d))
    elseif page=="arena" then
        if self.debut then
            local move=bill[self.book.order[self.opening]]
            local h=math.min(59,d.h*0.156)
            d:button("details","NEW POWER   ·   Details",d.w/2,self.layout.pads.L.y-h/2-7,
                math.min(394,d.w-20),h,d.gold,89,move.name)
        end
    elseif page=="pause" then pause(self,d,t)
    elseif page=="pick" then Deck.pick(self,d)
    elseif page=="loss" then loss(self,d,t)
    else waiting(self,d,t) end
end
return Screens
