# F/S Studio export. Extensions > F/S Studio > Export for Studio writes, next
# to each other:
#   <name>-studio.json  parts, timber and hardware (format fs-studio/1)
#   <name>.glb          the 3D model for Studio and the client's quote page
# Upload both on the job's estimate page in Studio (From SketchUp).
#
# Modelling rules (see STUDIO.md, "SketchUp rules"):
# - Every part is a group or component. Its size is its own geometry; the
#   longest side is the length (grain), the shortest the thickness.
# - The part's material is named as its Prices code: PLY18 (CNC sheet part),
#   PINE4219 (timber, cut from stock lengths). Paint the group or component,
#   or its faces.
# - Hardware is a component named "HW <CODE> ...", e.g. "HW RUNNER 500".
#   It is counted, not measured.
# - Hidden objects and hidden tags are left out.
require 'json'

module FS
  module StudioExport
    MM = 25.4 # SketchUp works in inches
    FORMAT = 'fs-studio/1'.freeze

    def self.mm(v)
      (v * MM * 10).round / 10.0
    end

    # Scale of each axis of a transformation (column lengths).
    def self.scales(t)
      a = t.to_a
      [0, 4, 8].map { |i| Math.sqrt(a[i]**2 + a[i + 1]**2 + a[i + 2]**2) }
    end

    def self.visible?(e)
      !e.hidden? && (e.layer.nil? || e.layer.visible?)
    end

    def self.material_of(e, entities, inherited)
      return e.material.display_name if e.material
      counts = Hash.new(0)
      entities.grep(Sketchup::Face) do |f|
        m = f.material || f.back_material
        counts[m.display_name] += f.area if m
      end
      counts.max_by { |_, a| a }&.first || inherited
    end

    def self.walk(entities, t, inherited, out)
      entities.each do |e|
        next unless (e.is_a?(Sketchup::Group) || e.is_a?(Sketchup::ComponentInstance)) && visible?(e)
        d = e.definition
        name = (e.is_a?(Sketchup::Group) && !e.name.empty? ? e.name : d.name).strip
        if name =~ /\AHW\s+([A-Z][A-Z0-9_-]*)\b/i
          out[:hardware][[Regexp.last_match(1).upcase, name]] += 1
          next
        end
        tt = t * e.transformation
        material = material_of(e, d.entities, inherited)
        faces = d.entities.grep(Sketchup::Face)
        unless faces.empty?
          box = Geom::BoundingBox.new
          faces.each { |f| f.vertices.each { |v| box.add(v.position) } }
          sx, sy, sz = scales(tt)
          a, w, th = [box.width * sx, box.height * sy, box.depth * sz].map { |v| mm(v) }.sort.reverse
          if th > 0.5
            key = [name.empty? ? 'Part' : name, material.to_s, a, w, th]
            out[:parts][key] += 1
          else
            out[:flat] << name
          end
        end
        walk(d.entities, tt, material, out)
      end
    end

    def self.export
      model = Sketchup.active_model
      out = { parts: Hash.new(0), hardware: Hash.new(0), flat: [] }
      walk(model.entities, Geom::Transformation.new, nil, out)
      if out[:parts].empty? && out[:hardware].empty?
        UI.messagebox("No parts found. Make each part a group or component, then export again.")
        return
      end
      title = model.title.empty? ? 'design' : model.title
      dir = model.path.empty? ? nil : File.dirname(model.path)
      path = UI.savepanel('Save the Studio export', dir, "#{title}-studio.json")
      return unless path
      path += '.json' unless path =~ /\.json\z/i
      data = {
        format: FORMAT,
        source: (model.path.empty? ? title : File.basename(model.path)),
        exported: Time.now.utc.strftime('%Y-%m-%dT%H:%M:%SZ'),
        sketchup: Sketchup.version,
        parts: out[:parts].map { |(n, m, a, w, th), q| { name: n, qty: q, a: a, d: w, t: th, material: m } },
        hardware: out[:hardware].map { |(code, n), q| { code: code, name: n, qty: q } }
      }
      File.write(path, JSON.pretty_generate(data))
      glb = path.sub(/(-studio)?\.json\z/i, '.glb')
      glb_ok = begin
        model.export(glb, false)
      rescue StandardError
        false
      end
      materials = data[:parts].map { |p| p[:material] }.uniq
      unnamed = data[:parts].count { |p| p[:material].empty? }
      msg = "Studio export saved:\n#{path}\n\n" \
            "#{data[:parts].sum { |p| p[:qty] }} parts in #{data[:parts].size} sizes; materials: #{materials.reject(&:empty?).join(', ')}\n" \
            "#{data[:hardware].sum { |h| h[:qty] }} hardware items\n"
      msg += "\n#{unnamed} part size(s) have no material: Studio treats them as CNC sheet parts by thickness." if unnamed > 0
      msg += "\nLeft out (no thickness): #{out[:flat].uniq.first(8).join(', ')}" unless out[:flat].empty?
      msg += glb_ok ? "\n\n3D model saved:\n#{glb}" : "\n\nThe 3D model was not saved. Use File > Export > 3D Model > glTF Binary (*.glb)."
      UI.messagebox(msg, MB_MULTILINE, 'F/S Studio export')
    end

    unless file_loaded?(__FILE__)
      menu = UI.menu('Extensions').add_submenu('F/S Studio')
      menu.add_item('Export for Studio') { export }
      menu.add_item('Modelling rules') do
        UI.messagebox(
          "Parts: groups or components, sized by their own geometry (longest = length along grain, shortest = thickness).\n\n" \
          "Material name = Prices code: PLY18 for CNC sheet parts, PINE4219 for timber cut from stock lengths.\n\n" \
          "Hardware: a component named \"HW CODE ...\", e.g. \"HW RUNNER 500\". Counted, not measured.\n\n" \
          'Hidden objects and hidden tags are left out.', MB_MULTILINE, 'F/S Studio · Modelling rules')
      end
      file_loaded(__FILE__)
    end
  end
end
