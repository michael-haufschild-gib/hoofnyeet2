-- Typed adapters for the platform fields used by Kiln queue, chord and save code.
local J=require("./js")
local N={}

function N.zeros(n)
    local out=J.new(n)
    for i=0,n-1 do out[i]=0 end
    out.set=function(other)
        assert(other.length<=n)
        for i=0,other.length-1 do out[i]=other[i] end
    end
    return out
end

function N.collection(kind,entries)
    local order,records={},{}
    local map={size=0}
    if kind=="Set" then
        -- The lowered for-of reads length and zero-based values in insertion order.
        setmetatable(map,{__index=function(t,index)
            if index=="length" then return t.size end
            if type(index)=="number" then return order[index+1] end
        end})
    end
    map.set=function(id,value)
        assert(id~=nil and value~=nil)
        if records[id]==nil then
            table.insert(order,id)
            map.size+=1
        end
        records[id]=value
        return map
    end
    map.add=function(id) return map.set(id,id) end
    map.get=function(id) return records[id] end
    map.has=function(id) return records[id]~=nil end
    map.delete=function(id)
        if records[id]==nil then return false end
        records[id]=nil
        map.size-=1
        table.remove(order,table.find(order,id))
        return true
    end
    map.values=function()
        local result=J.new(map.size)
        for i,id in ipairs(order) do result[i-1]=records[id] end
        return result
    end
    map.clear=function()
        table.clear(records)
        table.clear(order)
        map.size=0
    end
    if entries then
        for _,entry in J.iter(entries) do
            if kind=="Set" then map.add(entry) else map.set(entry[0],entry[1]) end
        end
    end
    return map
end

function N.entries(record)
    return J.map(J.keys(record),function(name) return J.args(name,record[name]) end)
end
function N.join(words,separator)
    assert(J.is(words) and type(separator)=="string")
    local parts=table.create(words.length)
    for i,word in J.iter(words) do
        assert(type(word)=="string","expected display words")
        parts[i+1]=word
    end
    return table.concat(parts,separator)
end

-- Decimal move numbers, clock pairs and milliseconds.
function N.padStart(digits,width,unit)
    assert((width==2 or width==3) and unit=="0" and string.match(digits,"^%d+$"),"unsupported display number")
    return if #digits>=width then digits else string.rep(unit,width-#digits)..digits
end

function N.findIndex(list,test)
    for i=0,list.length-1 do if test(list[i],i,list) then return i end end
    return -1
end
function N.day(s) return string.match(s,"^%d%d%d%d%-%d%d%-%d%d$")~=nil end

-- The host hands decode a typed, already unpacked envelope. No string save parser runs here.
function N.object(input)
    assert(type(input)=="table","expected a typed save record")
    return input
end

-- Only equality of two typed checkpoints is observable in progress.ts.
-- Keep numbers bit exact and distinguish explicit null from every container.
local function key(item)
    if item==J.null then return "z" end
    local t=type(item)
    if t=="nil" then return "u" end
    if t=="number" then return "n"..J.bits(if item==0 then 0 else item) end
    if t=="boolean" then return if item then "t" else "f" end
    if t=="string" then return "s"..tostring(#item)..":"..item end
    assert(t=="table","invalid checkpoint data")
    local parts={}
    if J.is(item) then
        for i=0,item.length-1 do parts[i+1]=key(item[i]) end
        return "["..table.concat(parts).."]"
    end
    local fields={}
    for k in pairs(item) do
        if k~=J.order then
            assert(type(k)=="string","invalid checkpoint field")
            table.insert(fields,k)
        end
    end
    table.sort(fields)
    for i,k in ipairs(fields) do parts[i]=key(k)..key(item[k]) end
    return "{"..table.concat(parts).."}"
end
N.key=key
return N
