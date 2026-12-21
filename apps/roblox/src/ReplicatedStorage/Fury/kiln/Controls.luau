local input=require("../shared/games_fury_src_input")
local physical=input.FURY_INPUT
local Controls={}
local arrows={Left=-1,Right=1,Up=-1,Down=1}
local dpad={DPadLeft=-1,DPadRight=1,DPadUp=-1,DPadDown=1}
local buttons={ButtonA=0,ButtonL1=4,ButtonR1=5,ButtonL2=6}
local dial={DPadUp=12,DPadDown=13,DPadLeft=14,DPadRight=15}
local mouse={MouseButton1=0,MouseButton3=1,MouseButton2=2}
local leg={L=true,P=true,R=true,S=true}
local function mapped(action)
    return if action=="sDown" then "S" else action
end
local function play(self,id,key,now,device)
    if self.screen=="practice" then self.studio:down(id,key,now,device)
    elseif self.screen=="arena" then self.match:down(id,key,now,device) end
end
local function move(self,direction)
    local d=self.draw
    if d.buttons==0 then return end
    d.gamepad=true
    local i=d.selected
    for _=1,d.buttons do
        i=(i-1+direction)%d.buttons+1
        if not leg[d.zones[i].key] then d.selected=i break end
    end
end
local function confirm(self,key,now)
    local d=self.draw
    local i=math.clamp(d.selected,1,math.max(1,d.buttons))
    if i>d.buttons or leg[d.zones[i].key] then return end
    d.gamepad=true
    self:command(d.zones[i].key,now)
end
local function back(self,now)
    if self.screen=="pause" then self:command("resume",now)
    elseif self.screen=="arena" then self:command("pause",now)
    elseif self.draw:find("skip") then self:command("skip",now)
    elseif self.draw:find("back") then self:command("back",now)
    elseif self.draw:find("quit") then self:command("quit",now) end
end
function Controls.key(self,name,now,contact)
    local room=self.studio
    local playing=self.screen=="arena" or (room and not room.preview and not room.playback)
    local inspect=name=="ButtonX" or (name=="Return" and self.screen=="arena")
    local index=dial[name] or buttons[name]
    if self.screen=="free" and index then
        self.draw.gamepad=true
        input.turnDial(bit32.lshift(1,index),function(change) self:command(change,now) end)
    elseif self.screen=="pick" and (name=="ButtonStart" or name=="P") then
        self:command("pause",now)
    elseif inspect and self.draw:find("details") then
        self:command("details",now)
    elseif name=="P" or name=="ButtonStart" or name=="ButtonB" or name=="Backspace" then
        back(self,now)
    elseif playing and (arrows[name] or #name==1) then
        local symbol=if arrows[name] then "Arrow"..name else "Key"..name
        local key=mapped(physical.keys[symbol])
        if key then play(self,contact or name,key,now,"key") end
    elseif playing and buttons[name] then
        play(self,contact or name,mapped(physical.pad[buttons[name]]),now,"pad")
    elseif self.screen~="arena" then
        local direction=dpad[name] or arrows[name]
        if direction then move(self,direction)
        elseif name=="Return" or name=="Space" or name=="ButtonA" or name=="ButtonX" then
            confirm(self,name,now)
        end
    end
end
function Controls.contact(self,id,kind,x,y,now)
    local d=self.draw
    d.gamepad=false
    if x<0 or x>=d.w or y<0 or y>=d.h then return end
    local key=d:hit(x,y)
    local code=mouse[kind]
    if code~=nil and code~=0 then key=mapped(physical.mouse[code])
    elseif not key and self.screen=="arena" then
        key=if code==0 then mapped(physical.mouse[0]) elseif x<d.w/2 then "L" else "R"
    end
    if leg[key] then play(self,id,key,now)
    elseif key then self:command(key,now) end
end
function Controls.release(self,id,now,aborted)
    if self.studio then self.studio:up(id,aborted)
    elseif self.match and self.match.held[id] then self.match:up(id,now,aborted or false) end
end
function Controls.wheel(self,now)
    local pad=mapped(physical.mouse.wheel)
    if not pad then return end
    play(self,"MouseWheel",pad,now)
    Controls.release(self,"MouseWheel",now,false)
end
function Controls.blur(self,now)
    if self.match then self.match:clear(now) end
    if self.studio then self.studio:clear() end
end
return Controls
