local J=require("../shared/js")
local show=require("../shared/game_types_command").commandShow
local bill=require("../shared/games_fury_src_audio_foley").FOOTWORK_FOLEY
local score=require("../shared/games_fury_src_audio_footwork").score
local step=require("../shared/game_tuning").STEP
local Acts={}

-- Build from the same strike index, pitch, trim and delay as live and rehearsal.
-- Only due voices enter the pool, including when two shows overlap.
local function parts(mark,start)
    local code=mark.code
    local script=show(code)
    local voices={}
    local index=-1
    for i,spot in J.iter(bill[code]) do
        if not spot.tick then index+=1 end
        local voice=score(spot,mark.side,script,index)
        if not voice then continue end
        voice.strike=index
        voice.on=spot.on
        voice.cue=code.."/"..i
        voice.whenS=start+voice.delay
        voice.key=voice.cue.."/"..start
        voice.bus="sfx"
        voice.offsetS=0
        table.insert(voices,voice)
    end
    return voices
end
local function killed(events,i,uid)
    for k=i+1,events.length-1 do
        local ev=events[k]
        if ev.uid~=uid then continue end
        if ev.type=="hit" then return false end
        if ev.type=="kill" then return ev.cause=="special" end
    end
    return false
end
function Acts.read(active,ev,events,i,at)
    local mark=ev.footwork
    if ev.type=="special" and ev.stage=="fire" then
        active[mark.code]={parts=parts(mark,at),hits={}}
    elseif ev.type=="hit" then
        local act=active[mark.code]
        if act and act.hits[mark.strike]~="ko" then
            act.hits[mark.strike]=if killed(events,i,ev.uid) then "ko" else at
        end
    end
end
local function audible(part,hits)
    local hit=hits[part.strike]
    if not part.on or hit=="ko" then return true end
    if not hit then return false end
    if part.on=="hit" then return true end
    -- The clean blow replaces a lethal contact at the same instant. No delayed splat.
    if math.abs(hit-part.whenS)>step/2 then return false end
    part.sound="court-clobber"
    return true
end
local function due(rows,at,push,owner,hits)
    local pending=0
    for _,part in ipairs(rows) do
        if part.whenS>at+1e-8 then
            pending+=1
            rows[pending]=part
        elseif not hits or audible(part,hits) then push(owner,part) end
    end
    for j=#rows,pending+1,-1 do rows[j]=nil end
    return pending
end
function Acts.tick(active,at,push,owner)
    for code,act in pairs(active) do
        if due(act.parts,at,push,owner,act.hits)==0 then active[code]=nil end
    end
end
function Acts.lesson(self,lesson,age,push)
    if lesson~=self.reel or age<self.last then
        self.reel=lesson
        self.parts=parts(lesson.figure,0)
    end
    self.last=age
    due(self.parts,age,push,self)
end
return Acts
