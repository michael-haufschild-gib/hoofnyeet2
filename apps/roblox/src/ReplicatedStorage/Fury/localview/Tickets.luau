local Selection=require("../shared/games_fury_src_ui_selection")
local Gate=require("../shared/games_fury_src_ui_start_gate")
local Guide=require("../shared/games_fury_src_ui_fury-title")
local path=require("../shared/game_content_realms").standardRoute()
local venue=require("../shared/game_content_venues").venueAt
local J=require("../shared/js")
local Tickets={}
local limit=Selection.FREE_PLAY_LIMIT
local shifts={down10=-10,minus=-1,plus=1,up10=10,first=-limit,last=limit}

function Tickets.open(self,key,nextPage,launch,now)
    if self.screen=="title" then
        if key=="continue" and not J.nilish(Guide.continueAt(self.save.run)) then launch(self,"continue",now)
        elseif key=="new" then nextPage(self,"new",now)
        elseif key=="free" then
            self.level=self.level or 1
            nextPage(self,"free",now)
        else return false end
        return true
    end
    if self.screen=="guide" then
        if key=="go" then
            local mode=self.mode
            self.mode=nil
            launch(self,mode,now)
        elseif key=="back" then
            nextPage(self,if type(self.mode)=="table" then "free" else "new",now)
            self.mode=nil
        end
        return true
    end
    local choice
    if self.screen=="free" then
        local delta=if type(key)=="number" then key else shifts[key]
        if delta then
            self.level=math.clamp(self.level+delta,1,limit)
            return true
        end
        if key=="play" then choice={freeLevel=self.level} end
    elseif self.screen=="new" then
        for _,row in J.iter(Gate.STARTS) do if row[0]==key then choice=key end end
    end
    if not choice then return false end
    local guide=Guide.guideBeforePlay(choice,self.device,Guide.continueAt(self.save.run))
    if not J.nilish(guide) then
        self.mode=choice
        nextPage(self,"guide",now)
    else launch(self,choice,now) end
    return true
end

function Tickets.draw(self,d,x,y,w,h)
    local width=w-24
    local free=self.screen=="free"
    d:words(if free then "FREE PLAY" else "PICK YOUR POISON",x,y-h*0.407,width,h*0.08,d.gold,99)
    if free then
        local level=self.level
        d:words(venue(path,level-1).title,x,y-h*0.301,width,h*0.065,d.cream,100)
        d:words("Level "..level,x,y-h*0.198,width*0.44,h*0.096,d.gold,100)
        d:button("first","1",x-width*0.38,y-h*0.2,width*0.21,h*0.112,d.cream,102)
        d:button("last",tostring(limit),x+width*0.38,y-h*0.2,width*0.21,h*0.112,d.cream,102)
        local function change(id,label,i,c)
            d:button(id,label,x+(i-2.5)*width/4,y-h*0.045,width*0.238,h*0.147,c,102)
        end
        change("down10","−10",1,d.cream)
        change("minus","−",2,d.mint)
        change("plus","+",3,d.mint)
        change("up10","+10",4,d.cream)
        if self.device=="gamepad" and d.gamepad then
            d.selected=d.buttons+1
            d:words("←→ 1   ·   ↑↓ 10   ·   LB RB 50   ·   No save",x,y+h*0.09,width,h*0.046,d.cream,100,"small")
        else
            d:words("No career progress or records",x,y+h*0.09,width,h*0.046,d.cream,100,"small")
        end
        d:button("play","Play level "..level,x,y+h*0.211,width,h*0.151,d.gold,103)
    else
        for i,row in J.iter(Gate.STARTS) do
            local level=Selection.startStop(row[0])+1
            local info="Level "..level.."   ·   "..row[2]
            d:button(row[0],row[1],x,y+h*(i-1.1)*0.209,width,h*0.19,if i==0 then d.gold elseif i==1 then d.mint else d.rose,101,info)
        end
    end
    d:button("back","Back",x,y+h*0.391,width,h*0.138,d.cream,102)
end
return Tickets
