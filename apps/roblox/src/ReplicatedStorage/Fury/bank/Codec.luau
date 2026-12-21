-- Dense tagged records preserve zero-length arrays, false, null and fractional charge.
local J=require("../shared/js")
local Save=require("../shared/games_fury_src_save_save").FURY_SAVE
local Native=require("../shared/Native")
local Codec={}
function Codec.dense(t,limit)
    if type(t)~="table" or getmetatable(t)~=nil then return false end
    local n=#t
    if n>limit then return false end
    local count=0
    for key in pairs(t) do
        count+=1
        if count>n or not J.integer(key) or key<1 or key>n then return false end
    end
    return n==count
end
local function scalar(value)
    local t=type(value)
    if t=="string" then assert(#value<=4096 and utf8.len(value)) return value end
    if t=="boolean" or J.safe(value) then return value end
    error("invalid scalar")
end
function Codec.pack(input)
    if input==J.null then return {"n"} end
    if J.finite(input) and not J.safe(input) then return {"f",J.bits(input)} end
    if type(input)~="table" then return scalar(input) end
    if J.is(input) then
        local out={"a"}
        for i=0,input.length-1 do out[i+2]=Codec.pack(input[i]) end
        return out
    end
    local out={"o"}
    local keys={}
    for k in pairs(input) do
        assert(type(k)=="string" and #k<=128)
        table.insert(keys,k)
    end
    table.sort(keys)
    for _,k in ipairs(keys) do
        table.insert(out,k)
        table.insert(out,Codec.pack(input[k]))
    end
    return out
end
local function value(data,level,left)
    assert(level<16 and left[1]>0,"record too large")
    left[1]-=1
    if type(data)~="table" then return scalar(data) end
    assert(Codec.dense(data,8192),"bad container")
    local kind=data[1]
    if kind=="n" and #data==1 then return J.null end
    if kind=="f" and #data==2 then
        assert(type(data[2])=="string" and #data[2]==16 and string.match(data[2],"^%x+$"))
        local n=J.fromBits(data[2])
        assert(J.finite(n))
        return n
    end
    if kind=="a" then
        local out=J.new(#data-1)
        for i=2,#data do out[i-2]=value(data[i],level+1,left) end
        return out
    end
    assert(kind=="o" and #data%2==1)
    local obj={}
    for i=2,#data,2 do
        local field=data[i]
        assert(type(field)=="string" and #field<=128 and obj[field]==nil,"bad field")
        obj[field]=value(data[i+1],level+1,left)
    end
    return obj
end
function Codec.unpack(data)
    return value(data,0,{32768})
end
function Codec.upgrade(version,data)
    assert(J.integer(version) and version>=1 and version<=Save.version,"unsupported save")
    local raw=Codec.unpack(data)
    assert(type(raw)=="table" and not J.is(raw) and J.safe(raw.coins) and J.safe(raw.best),"unreadable save")
    for from=version,Save.version-1 do raw=Save.migrate[from](raw) end
    return Save.parse(raw)
end

-- An agreement check only. The server derives every reward by replaying the input.
function Codec.witness(save)
    local data=Native.key(save)
    local a,b=1,0
    for i=1,#data do
        a=(a+string.byte(data,i))%65521
        b=(b+a)%65521
    end
    return b*65536+a
end
return Codec
