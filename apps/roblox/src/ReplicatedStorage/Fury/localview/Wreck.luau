local J=require("../shared/js")
local D=require("../shared/game_demolition")
local T=require("../shared/game_tuning")
local Lots=require("../shared/games_fury_src_view_demolition_board").LOTS
local Seats=require("../shared/games_fury_src_view_demolition_evacuation").SEATS
local Finish=require("../shared/games_fury_src_view_demolition_payoff").FINALE
local Vault=require("../shared/games_fury_src_view_demolition_vault").ScrapVault
local Pads=require("../shared/games_fury_src_controls").demolitionPads
local Pony=require("./Pony")
local Shell=require("./Shell")
local Wreck={}
Wreck.__index=Wreck

function Wreck.new(data,clips)
    return setmetatable({actor=Pony.new(data,clips),hits={},plant={}},Wreck)
end
function Wreck:reset()
    self.finish,self.round,self.shell,self.vault=nil,nil,nil,nil
    table.clear(self.hits)
    table.clear(self.plant)
    self.actor.when=-300
    self.actor.faceAt=-300
    self.actor.act=""
end
local function bind(self,round)
    if self.round==round then return end
    self:reset()
    self.round=round
    self.shell=Shell.new(round)
    self.vault=Vault(round,self.shell.bound[0])
end
local function contact(self,tick,damage)
    local edge,bend=self.shell:pose(tick,damage)
    return edge-self.vault.inset-bend*(6+self.vault.belt*0.08)
end
function Wreck:hit(s,ev)
    bind(self,s.demolition)
    self.actor:event(s,ev)
    local mark=ev.demolition
    local damage=mark.damage/D.demolitionSeam(s.demolition)
    local section=if mark.reaction=="dent" then 0 else math.floor(damage)
    self.vault.pose(D.workshopTick(s.step-s.levelStep))
    self.shell:hit(s.step,self.vault.side,ev.grade=="perfect",section)
    self.vault.strike(ev.side,contact(self,s.step,damage))
    self.plant[ev.side]=s.step
    if section==0 then return end
    self.hits[section]=s.step
    if section==4 then self.finish=s.step end
end

-- Preserve the sampled hip and extend the leg to its planted point, independently for each key.
local function rear(self,key,name,dx,dy,w,h,turn)
    local at=self.plant[key]
    local age=if at then self.tick-at else 100
    if age<0 or age>=16 then return name,dx,dy,w,h,turn end
    local v=self.vault
    local shoe=v.shoes[key]
    shoe.hold(self.edge)
    local hipX=dx+math.sin(math.rad(turn))*h*0.46
    local hipY=dy-math.cos(math.rad(turn))*h*0.46
    local ax=(shoe.x-v.x)*v.side-hipX
    local ay=shoe.y-self.shift-hipY
    local lead=math.clamp((16-age)/9,0,1)
    local distance=math.sqrt(ax*ax+ay*ay)
    local angle=math.deg(math.atan2(-ax,ay))
    local arc=(angle-turn+180)%360-180
    local tx=hipX+ax*0.5
    local ty=hipY+ay*0.5
    return "sprites/straightLeg",dx+(tx-dx)*lead,dy+(ty-dy)*lead,w,h+(distance-h)*lead,turn+arc*lead
end

function Wreck:joint(i,name,dx,dy,w,h,turn)
    local v=self.vault
    local air=math.clamp(v.rise/0.62,0,1)
    local profile=1-v.turn
    local target=if i==1 then -59 elseif i==7 then 32 else 0
    if i==1 or i==4 or i==7 then
        dx+=(target*profile-dx)*air
        local pitch=if i==1 then 58 elseif i==4 then 22 else -36
        turn+=(pitch*profile-turn)*air
        if i==7 then dy+=(-97-dy)*air end
        if i==4 then dy+=(-57-dy)*air end
    else
        local across=if i<=3 then -14 else 14
        dx+=(across*v.side-dx)*v.turn
        local swing=if i==3 or i==6 then -58 else 29
        turn+=(swing*profile+across*v.side*v.turn-turn)*air
        dy-=12*air
        if i==2 or i==5 then return rear(self,if i==2 then -1 else 1,name,dx,dy,w,h,turn) end
    end
    return name,dx,dy,w,h,turn
end

local function chip(self,draw,key)
    local at=self.plant[key]
    if not at then return end
    local t=(self.tick-at)*T.STEP
    if t<0 or t>0.26 then return end
    local shoe=self.vault.shoes[key]
    for i=1,4 do
        local dx=shoe.x+(i-2.5)*95*t
        local dy=shoe.y+t*(660*t-124-39*i)
        draw:box(self.x+dx*self.k,self.y+dy*self.k,9*self.k,4*self.k,
            if i%2==1 then draw.gold else draw.cream,46,1-t/0.26,key*(i+1)*t*230)
    end
end

local function rescue(self,draw,lap)
    for i,seat in J.iter(Seats) do
        local row=1+math.floor(i/3)
        local at=self.hits[row]
        local age=if at then (self.tick-at)*T.STEP-(i%3)*0.025 else -1
        if not at and row<=self.damage then age=1 end
        local spread=1-(1-math.clamp(age/0.67,0,1))^3
        local sway=math.sin(self.tick*T.STEP*3.9+i)
        local x=seat[0]+(seat[3]-seat[0]+sway*9)*spread
        local y=seat[1]+(seat[4]-seat[1])*spread-45*math.sin(spread*math.pi)+5*sway
        local px=self.x+x*self.k
        local py=self.y+y*self.k
        if age>0.045 then
            local wide=math.clamp((age-0.045)/0.16,0,1)
            draw:art(self.key.."5",px,py-(19+seat[2]*0.36)*self.k,62*self.k*wide,62*self.k,54,sway*-7)
        end
        draw:art(self.key..(3+(i+lap)%2),px,py,seat[2]*self.k,seat[2]*self.k,55,sway*9)
    end
end
local function punchline(self,draw,target)
    local age=(self.tick-self.finish)*T.STEP
    local size=Finish[target][1]*self.k
    local y=self.y-self.k*(55+math.min(1,age*3.7)*78+math.sin(math.min(age*6,math.pi))*69)
    if target=="box" then draw:art(self.key.."5",self.x,y-40*self.k,size*1.55,size*1.55,52,8) end
    if target=="binder" then
        for i=1,9 do
            local t=math.max(0,age-i*0.04)
            local x=self.x+math.sin(i*124)*150*t*self.k
            local py=self.y+self.k*(t*(310*t-485)-35)
            draw:art(self.key.."3",x,py,52*self.k,52*self.k,52,t*243+i*33)
        end
    end
    draw:art(self.key..(if target=="box" then 3 else 5),self.x,y,size,size,53,math.sin(age*12)*12)
end
local function stage(self,draw,s)
    local v=self.vault
    local x,y,k=self.x,self.y,self.k
    local id=s.demolition.target
    self.shell:draw(draw,x,y,k)
    self.shift=-v.rise*v.lift+v.crouch*8
    local px=x+v.x*k
    draw:box(px,y,85*k,7*k,draw.ink,13,0.42*(1-v.rise*0.76))
    self.actor:draw(draw,s,self.tick,px,y+self.shift*k,k,28,-v.side,self)
    chip(self,draw,-1)
    chip(self,draw,1)
    if id=="orphanage" then rescue(self,draw,s.demolition.lap)
    elseif self.finish then punchline(self,draw,id) end
end
local function board(self,draw,s,layout,active,best,held)
    local pads=Pads(layout)
    for side=-1,1,2 do
        local key=if side==-1 then "L" else "R"
        local p=pads[key]
        local double=active and D.demolitionDouble(s.demolition,side)
        local fill=if double then draw.gold else draw.mint
        local label=if key=="L" then "HOOF" else "YEET"
        draw:button(key,label,p.x+p.w/2,p.y+p.h/2,p.w,p.h,fill,83,
            if double then "DOUBLE" else nil,held and held[key])
    end
    local round=s.demolition
    local result=D.demolitionResult(round)
    local stamp=string.format("%.2f s",round.ticks*T.STEP)
    local split=if best and not J.nilish(best) then string.format("   PB %.2f s",best*T.STEP) else ""
    if result=="wrecked" then stamp="WRECKED!  "..stamp
    elseif result=="timeout" then stamp="TIME UP"
    else stamp..=string.format("  /  %.0f s",D.DEMOLITION_LIMIT*T.STEP) end
    local size=math.min(27,22*layout.ui)
    local width=math.min(draw.w-96,525)
    draw:box(self.x,29,width+9,54,draw.ink,70,0.94)
    draw:words(Lots[round.target],self.x,17,width,size,draw.cream,71)
    draw:words(stamp..split,self.x,41,width,size*0.9,draw.gold,71)
    local span=width/4
    for i=0,3 do
        local level=math.clamp(self.damage-i,0,1)
        local x=self.x+(i-2)*span
        draw:box(x+span/2,58,span-3,5,draw.plum,71)
        draw:box(x+span*level/2,58,(span-3)*level,5,draw.mint,72)
    end
end
function Wreck:draw(draw,s,time,layout,floor,best,held)
    local round=s.demolition
    bind(self,round)
    self.x,self.y=draw.w/2,floor
    self.key=self.shell.key
    self.tick=time/T.STEP
    self.damage=round.damage/D.demolitionSeam(round)
    self.vault.pose(D.workshopTick(self.tick-s.levelStep))
    self.edge=contact(self,self.tick,self.damage)
    local clearance=math.max(300,self.vault.lift+144)
    self.k=math.min(draw.w/624,(floor-62)/clearance,1.6)
    stage(self,draw,s)
    local call=D.demolitionCall(s)
    board(self,draw,s,layout,call==0 or call=="playing",best,held)
    if call=="ready" or type(call)=="number" then
        local label=if call=="ready" then "DEMOLITION" elseif call==0 then "GO!" else tostring(call)
        local wide=math.min(draw.w*0.86,if call=="ready" then 410 else 153)
        local tall=math.clamp((floor-62)*0.23,30,76)
        local y=65+tall*0.56
        draw:box(self.x,y,wide,tall,draw.ink,76,0.9)
        draw:words(label,self.x,y,wide*0.95,tall*0.87,draw.gold,77)
    end
end
return Wreck
