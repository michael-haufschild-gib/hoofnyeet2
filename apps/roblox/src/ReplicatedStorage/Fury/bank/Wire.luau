local J=require("../shared/js")
local Input=require("../shared/games_fury_src_input")
local command=require("../shared/games_fury_src_game").furyCommand
local C=require("./Codec")
local Wire={window=30,edges=96,backlog=64}
local symbols={}
for _,key in ipairs({"L","R","P","sDown","sUp","cancel"}) do symbols[key]=key end
for _,pair in J.iter(Input.FURY_CHORDS.pairs) do
    local chord=pair[2]
    symbols[chord.held..chord.key]=chord
end
for i=0,3 do symbols["pick"..i]=command({type="pick",index=i}) end
symbols.X=command({type="reroll"})
function Wire.encode(action)
    if type(action)~="table" then return action end
    if action.pick~=nil then return "pick"..action.pick end
    return action.held..action.key
end
function Wire.decode(word)
    if type(word)~="string" or #word>6 then return nil end
    return symbols[word]
end
local function checked(rows,limit,first,last,settlement)
    if not C.dense(rows,limit) then return false end
    local prev=first-1
    for _,row in ipairs(rows) do
        if not C.dense(row,2) or #row~=2 then return false end
        local tick,word=row[1],row[2]
        if not J.safe(tick) or tick<prev or tick<first or tick>last then return false end
        if settlement then
            if not J.safe(word) or word<0 or word>4294967295 or tick==prev then return false end
        elseif not Wire.decode(word) then return false end
        prev=tick
    end
    return true
end

-- A batch certifies a complete interval, including ticks without any edges.
function Wire.valid(packet,id,seq,attempt,previous)
    if not C.dense(packet,8) or #packet~=8 then return false end
    if packet[1]~=id or packet[2]~=seq or packet[3]~=attempt then return false end
    local first,last,op=packet[4],packet[5],packet[8]
    if first~=previous+1 or not J.safe(last) or last-previous>Wire.window then return false end
    if op~="again" and op~="restart" and op~="step" then return false end
    if last<previous or (last==previous and op=="step") then return false end
    return checked(packet[6],Wire.edges,first,last,false) and checked(packet[7],2,first,last,true)
end
return Wire
