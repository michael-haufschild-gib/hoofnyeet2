local codec=game:GetService("EncodingService")
local assets=game:GetService("AssetService")
local algorithm=Enum.CompressionAlgorithm.Zstd

local function unpackPixels(parts,width,height)
    local len=0
    for _,part in ipairs(parts) do len+=buffer.len(part) end
    local compressed=buffer.create(len)
    local index=0
    for _,part in ipairs(parts) do
        buffer.copy(compressed,index,part)
        index+=buffer.len(part)
    end
    assert(codec:GetDecompressedBufferSize(compressed,algorithm)==width*height*4,"atlas length")
    local rgba=codec:DecompressBuffer(compressed,algorithm)
    assert(buffer.len(rgba)==width*height*4,"bad pixels")
    return rgba
end
local function configure(image,rgba)
    image:WritePixelsBuffer(Vector2.zero,image.Size,rgba)
    return Content.fromObject(image)
end
local function picture(parts,width,height)
    local rgba=unpackPixels(parts,width,height)
    local image=assets:CreateEditableImage({Size=Vector2.new(width,height)})
    assert(image,"editable image budget")
    local ok,content=pcall(configure,image,rgba)
    if not ok then image:Destroy() error(content) end
    return {value=content,free=function() image:Destroy() end}
end
return picture
