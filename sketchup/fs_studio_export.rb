# F/S Studio export for SketchUp: loader. Install the .rbz from
# Extensions > Extension Manager > Install Extension.
require 'sketchup.rb'
require 'extensions.rb'

module FS
  module StudioExport
    unless file_loaded?(__FILE__)
      ex = SketchupExtension.new('F/S Studio export', 'fs_studio_export/main')
      ex.description = 'Exports parts, timber and hardware (fs-studio/1 JSON) and a GLB 3D model for Furnell Strinati Studio.'
      ex.version = '1.0.0'
      ex.creator = 'Furnell Strinati'
      Sketchup.register_extension(ex, true)
      file_loaded(__FILE__)
    end
  end
end
