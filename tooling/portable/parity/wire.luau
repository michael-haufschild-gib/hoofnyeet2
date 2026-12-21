local J=require("./js")
local stringMemo, numberMemo = {}, {}
local function text(s)
    if stringMemo[s] then return stringMemo[s] end
    local parts={}
    for i=0,J.text.length(s)-1 do
        local u=J.text.unit(s,i)
        parts[i+1]=string.format("%02x%02x",u%256,math.floor(u/256))
    end
    local out='["utf16le","'..table.concat(parts)..'"]'
    if #s<=100 then stringMemo[s]=out end
    return out
end
local function number(x)
    if x~=0 and numberMemo[x] then return numberMemo[x] end
    assert(J.finite(x),"non-finite outcome")
    local encoded='["f64","'..J.bits(x)..'"]'
    if x~=0 and x==math.floor(x) and math.abs(x)<65536 then numberMemo[x]=encoded end
    return encoded
end
local function encode(v)
    if type(v)=="number" then return number(v) end
    if v==J.null then return '["null",false]' end
    if type(v)=="string" then return text(v) end
    if type(v)=="boolean" then return tostring(v) end
    if type(v)~="table" then error("invalid type "..type(v)) end
    local pieces={}
    if J.is(v) then
        for i=0,v.length-1 do pieces[i+1]=encode(v[i]) end
        return '["list",['..table.concat(pieces,",")..']]'
    end
    for k,value in pairs(v) do
        if k~=J.order then
            pieces[#pieces+1]='['..J.text.quote(J.str(k))..','..encode(value)..']'
        end
    end
    return '["record",['..table.concat(pieces,",")..']]'
end
return encode
