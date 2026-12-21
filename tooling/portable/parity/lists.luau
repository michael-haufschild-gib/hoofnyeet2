-- Every projected array is indexed from zero. An object with numeric side keys stays an object.
local List = {}
local marker = {}
function List.new(n, t)
    t = t or {}
    t.length = n
    return setmetatable(t, marker)
end
function List.is(t) return getmetatable(t) == marker end
function List.set(t, key, item)
    if type(key) == "number" and key >= t.length then t.length = key + 1 end
    t[key] = item
    return item
end
function List.resize(t, n)
    for i = n, t.length - 1 do t[i] = nil end
    t.length = n
    return n
end
function List.args(...)
    local n = select("#", ...)
    local t = List.new(n)
    for i = 0,n-1 do t[i] = select(i+1, ...) end
    return t
end
function List.unpack(t)
    return table.unpack(t, 0, t.length - 1)
end
function List.iter(t)
    local i = -1
    return function()
        i += 1
        if i < t.length then return i, t[i] end
        return nil
    end
end
function List.push(t, ...)
    local n = select("#", ...)
    local start = t.length
    for i = 1,n do t[start+i-1] = select(i, ...) end
    t.length += n
    return t.length
end
function List.pop(t)
    if t.length == 0 then return nil end
    local i = t.length - 1
    local item = t[i]
    t.length, t[i] = i, nil
    return item
end
function List.splice(t, at, count)
    local n = t.length
    at = if at < 0 then math.max(0, at+n) else math.min(at,n)
    count = math.max(0, math.min(n - at, count))
    local old = List.new(count)
    for i = 0,count-1 do old[i] = t[at+i] end
    for i = at,n-count-1 do t[i] = t[i+count] end
    List.resize(t, n-count)
    return old
end
function List.shift(t) return List.splice(t,0,1)[0] end
function List.at(t, i) return t[if i<0 then t.length+i else i] end
function List.slice(t, first, last)
    local n = t.length
    first, last = first or 0,last or n
    if first < 0 then first += n end
    if last < 0 then last += n end
    first, last = math.max(0,first),math.min(n,last)
    local out = List.new(math.max(0,last-first))
    for i = 0,out.length-1 do out[i] = t[first+i] end
    return out
end
function List.concat(...)
    local result = List.new(0)
    for i=1,select("#", ...) do
        local src = select(i,...)
        for j = 0,src.length-1 do List.push(result,src[j]) end
    end
    return result
end
function List.entries(t)
    local out = List.new(t.length)
    for i = 0,t.length-1 do out[i] = List.args(i,t[i]) end
    return out
end
function List.indexOf(t, item)
    for i = 0,t.length-1 do if t[i] == item then return i end end
    return -1
end
function List.lastIndexOf(t, item, ...)
    local supplied = ...
    local first = if select("#", ...) == 0 then t.length - 1 else supplied or 0
    -- JS counts a negative starting index from the end, including the index itself.
    first = if first ~= first or math.abs(first) < 1 then 0 else math.modf(first)
    if first < 0 then first += t.length end
    for i = math.min(first, t.length - 1), 0, -1 do
        if t[i] == item then return i end
    end
    return -1
end
function List.reverse(t)
    for i = 0,math.floor(t.length/2)-1 do
        local other = t.length - i - 1
        t[i], t[other] = t[other], t[i]
    end
    return t
end
function List.includes(t, item)
    if type(t) == "string" then return string.find(t,item,1,true) ~= nil end
    return List.indexOf(t,item) >= 0
end
function List.map(t, action)
    local out = List.new(t.length)
    for i = 0,t.length-1 do out[i] = action(t[i],i,t) end
    return out
end
function List.flatMap(t, action)
    local out = List.new(0)
    for i=0,t.length-1 do
        local value = action(t[i],i,t)
        if List.is(value) then
            for j = 0,value.length-1 do List.push(out, value[j]) end
        else List.push(out,value) end
    end
    return out
end
function List.sort(t, compare)
    -- Carry the input rank through equal keys. Luau's table.sort does not promise stability.
    local order, sorted = {}, {}
    for i = 0,t.length-1 do order[i+1] = i end
    table.sort(order,function(a,b)
        local d = compare(t[a],t[b])
        if d == 0 or d ~= d then return a < b end
        return d < 0
    end)
    for i,index in ipairs(order) do sorted[i] = t[index] end
    for i=0,t.length-1 do t[i] = sorted[i+1] end
    return t
end
function List.unique(t)
    local seen, result = {}, List.new(0)
    for i = 0,t.length-1 do
        local val = t[i]
        if not seen[val] then
            seen[val] = true
            List.push(result,val)
        end
    end
    result.size = result.length
    return result
end
return List
