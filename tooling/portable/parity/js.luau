local List = require("./lists")
local Text = require("./text")
local J = table.clone(List)
J.text = Text
J.null = table.freeze({})
J.order = table.freeze({})
function J.truth(x)
    return x ~= nil and x ~= false and x ~= 0 and x ~= "" and x == x and x ~= J.null
end
function J.nilish(x) return x == nil or x == J.null end
function J.fallback(x, other)
    if J.nilish(x) then return other() end
    return x
end
function J.andThen(x, other)
    if J.truth(x) then return other() end
    return x
end
function J.orElse(x, other)
    if J.truth(x) then return x end
    return other()
end
function J.typeof(x)
    if x == nil then return "undefined" end
    if type(x) == "table" then return "object" end
    return type(x)
end
function J.str(x)
    if x == nil then return "undefined" end
    if x == J.null then return "null" end
    if x == 0 then return "0" end
    if type(x) == "number" and math.abs(x) < 1e21 and math.floor(x) == x then return string.format("%.0f", x) end
    return tostring(x)
end
function J.num(x)
    if x == true then return 1 end
    if x == false or x == J.null or x == "" then return 0 end
    local value = tonumber(x)
    if value then return value end
    return 0/0
end
function J.add(a,b)
    if type(a) == "string" or type(b) == "string" then return J.str(a) .. J.str(b) end
    return a+b
end
function J.set(t,k,v)
    if List.is(t) then return List.set(t,k,v) end
    t[k] = v
    return v
end
function J.get(t,k)
    if type(t) == "string" and type(k) == "number" then return Text.at(t,k) end
    return t[k]
end
function J.opt(t,k)
    if J.nilish(t) then return nil end
    if k == "length" then return J.len(t) end
    return J.get(t,k)
end
function J.len(t)
    if type(t) == "string" then return Text.length(t) end
    return t.length
end
function J.hasOwn(t,k) return t[k] ~= nil end
function J.ordered(t, keys)
    t[J.order] = keys
    return t
end
function J.keys(t)
    local order = t[J.order]
    assert(order, "Object.keys must preserve declared order")
    local out = List.new(0)
    for _,key in ipairs(order) do if t[key] ~= nil then List.push(out,key) end end
    return out
end
function J.values(t) return List.map(J.keys(t),function(k) return t[k] end) end
function J.assign(to,...)
    for i=1,select("#",...) do
        local src = select(i,...)
        if not J.nilish(src) then
            for k,v in pairs(src) do if k ~= J.order then to[k] = v end end
        end
    end
    return to
end
function J.find(t, predicate)
    for i=0,t.length-1 do if J.truth(predicate(t[i],i,t)) then return t[i] end end
    return nil
end
function J.some(t, predicate)
    for i=0,t.length-1 do if J.truth(predicate(t[i],i,t)) then return true end end
    return false
end
function J.every(t, predicate)
    for i=0,t.length-1 do if not J.truth(predicate(t[i],i,t)) then return false end end
    return true
end
function J.filter(t, predicate)
    local out = List.new(0)
    for i=0,t.length-1 do if J.truth(predicate(t[i],i,t)) then List.push(out,t[i]) end end
    return out
end
function J.round(x)
    if x == 0 then return x end
    if x >= -0.5 and x < 0 then return -0.0 end
    local low = math.floor(x)
    return if x - low >= 0.5 then low+1 else low
end
function J.finite(x) return type(x)=="number" and math.abs(x)<math.huge end
function J.integer(x) return J.finite(x) and math.floor(x)==x end
function J.safe(x) return J.integer(x) and math.abs(x)<=9007199254740991 end
function J.nan(x) return x ~= x end
function J.signed(x) return if x>=2147483648 then x-4294967296 else x end
function J.imul(a,b)
    local left,right = bit32.band(a,65535),bit32.band(b,65535)
    local carry = left*bit32.rshift(b,16)+bit32.rshift(a,16)*right
    return J.signed(bit32.band(left*right+bit32.lshift(carry,16),0xffffffff))
end
function J.split(t,sep)
    local parts = string.split(t,sep)
    local out = List.new(#parts)
    for i,part in ipairs(parts) do out[i-1]=part end
    return out
end
function J.replace(t,needle,value)
    if type(needle)=="table" then
        return (string.gsub(t,needle.pattern,value,1))
    end
    local a,b=string.find(t,needle,1,true)
    if not a then return t end
    return string.sub(t,1,a-1)..value..string.sub(t,b+1)
end
function J.exec(pattern,t)
    local found = table.pack(string.find(t,pattern.pattern))
    if not found[1] then return J.null end
    local out = List.new(found.n-1)
    out[0] = string.sub(t,found[1],found[2])
    for i=3,found.n do out[i-2] = found[i] end
    return out
end
function J.fromBits(s)
    if s == "nan" then return 0/0 end
    local b = buffer.create(8)
    buffer.writeu32(b,0,tonumber(string.sub(s,9),16))
    buffer.writeu32(b,4,tonumber(string.sub(s,1,8),16))
    return buffer.readf64(b,0)
end
local scratch = buffer.create(8)
function J.bits(n)
    if n~=n then return "nan" end
    buffer.writef64(scratch,0,n)
    return string.format("%08x%08x",buffer.readu32(scratch,4),buffer.readu32(scratch,0))
end
return J
