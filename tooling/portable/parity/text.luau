-- Text travels as one to three bytes per UTF-16 code unit so lone surrogates survive.
local Text = {}
local function step(s, i)
    local a = string.byte(s, i)
    if not a then return nil, i end
    if a < 128 then return a, i + 1 end
    local b = string.byte(s, i + 1) - 128
    if a < 224 then return (a - 192) * 64 + b, i + 2 end
    assert(a < 240, "Non-projected text must enter through the JS codec")
    return (a - 224) * 4096 + b * 64 + string.byte(s, i + 2) - 128, i + 3
end
local memo = {}
local function units(text)
    local hit = memo[text]
    if hit then return hit end
    local v, i = {}, 1
    while i <= #text do
        local value, n = step(text, i)
        v[#v + 1], i = value, n
    end
    if #text <= 100 then memo[text] = v end
    return v
end
function Text.length(s)
    if not string.find(s, "[\128-\255]") then return #s end
    return #units(s)
end
function Text.unit(s, n)
    if not string.find(s, "[\128-\255]") then return string.byte(s,n+1) end
    return units(s)[n+1]
end
function Text.point(s, n)
    local first = Text.unit(s, n)
    if not first or first < 0xd800 or first > 0xdbff then return first end
    local last = Text.unit(s, n + 1)
    if not last or last < 0xdc00 or last > 0xdfff then return first end
    return (first-0xd800) * 1024 + last - 0xdc00 + 0x10000
end
function Text.at(s, n)
    local u = Text.unit(s, n)
    if u then return utf8.char(u) end
    return nil
end
function Text.charAt(s, index)
    local i = if not index or index ~= index then 0 else math.modf(index)
    if i < 0 or i >= Text.length(s) then return "" end
    return Text.at(s, i)
end
function Text.quote(s)
    if not string.find(s, '[\000-\031\127-\255"\\]') then return '"' .. s .. '"' end
    local chars, i = {'"'}, 1
    while i <= #s do
        local value, n = step(s, i)
        if value < 32 or value >= 127 or value == 34 or value == 92 then
            chars[#chars + 1] = string.format("\\u%04x", value)
        else
            chars[#chars + 1] = string.char(value)
        end
        i = n
    end
    chars[#chars + 1] = '"'
    return table.concat(chars)
end
return Text
