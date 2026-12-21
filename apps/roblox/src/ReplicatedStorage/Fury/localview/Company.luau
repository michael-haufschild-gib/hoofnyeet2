-- Each paid command keeps its own clock. Contact order follows the simulation's event list.
local Performance=require("./Performance")
local Company={}
Company.__index=Company

function Company.new(clips)
    return setmetatable({clips=clips,live={},spare={}},Company)
end
function Company:find(code)
    for _,act in ipairs(self.live) do if act.code==code then return act end end
end
local function retire(self,i)
    local act=table.remove(self.live,i)
    act:stop()
    if #self.spare<3 then table.insert(self.spare,act) end
end
function Company:stop()
    for i=#self.live,1,-1 do retire(self,i) end
    self.code=nil
end
function Company:event(s,ev,positions)
    if ev.type=="phase" and (ev.phase=="dead" or ev.phase=="pick" or ev.phase=="travel") then
        self:stop()
    elseif ev.type=="special" and ev.stage=="fire" and ev.footwork then
        local act=table.remove(self.spare) or Performance.new(self.clips)
        self.code=ev.footwork.code
        act:start(self.code,s.step)
        act.move=s.meter.special
        table.insert(self.live,act)
    elseif ev.type=="hit" then
        for _,act in ipairs(self.live) do
            -- A later blow on the same enemy owns the kill, including a plain hoof.
            act.requests[ev.uid]=nil
            if ev.footwork and act.code==ev.footwork.code then
                act:event(s,ev,positions and positions[ev.uid])
            end
        end
    elseif ev.type=="kill" then
        for _,act in ipairs(self.live) do if act:event(s,ev) then return true end end
    end
    return false
end
function Company:draw(d,s,tick,x,floor,k,h,members)
    if #self.live==0 then return end
    if s.phase=="dead" or s.phase=="pick" or s.phase=="travel" then self:stop() return end
    for i=#self.live,1,-1 do
        local act=self.live[i]
        local clip=act.clips and act.clips[act.code]
        if not clip then
            if tick-act.origin>act.script.ticks then retire(self,i) end
            continue
        end
        act:follow(s,members)
        act.depth=if act.lastHit and s.step-act.lastHit<14 then 26 else 25
        if not act:draw(d,tick,x,floor,k,h,false) then retire(self,i) end
    end
    local current=self.live[#self.live]
    self.code=current and current.code
end
-- Grow the shared sprite reserve only when a chain can exceed the ordinary budget.
function Company:capacity(peak)
    local count=0
    for _,act in ipairs(self.live) do
        local clip=self.clips and self.clips[act.code]
        count+=if clip then clip.peak else peak
    end
    return count
end
return Company
