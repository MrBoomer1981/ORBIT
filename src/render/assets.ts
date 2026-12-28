import { LinearMipmapLinearFilter, RepeatWrapping, Texture, TextureLoader } from 'three'
export class Assets {
  loaded = 0
  gpuBytes = 0
  failed: string[] = []
  private loader = new TextureLoader()
  async map(name: string, uniform: { value: Texture | null }) {
    try {
      const tex = await this.loader.loadAsync(import.meta.env.BASE_URL + 'maps/' + name + '.jpg')
      tex.wrapS = RepeatWrapping
      tex.minFilter = LinearMipmapLinearFilter
      tex.anisotropy = 4
      this.gpuBytes += (tex.image.width * tex.image.height * 4 * 4) / 3
      uniform.value = tex
      this.loaded++
    } catch {
      this.failed.push(name)
    }
  }
}
