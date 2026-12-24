# 音效来源

雨声（rain）、海浪（waves）、篝火（fire）和四种提示音（start、stop、focus-bell、break-wood）由 OpenAI Sound 为一事生成。素材经过剪辑、滤波、声道平衡、峰值控制和响度调整，导出为 MP3。海浪右声道校正了极性，以减少单声道播放时的抵消。

其余三段录音来自 [Blanket](https://github.com/rafaelmardojai/blanket) 0.8.0。

| 文件 | 原名 | 录音者 | 授权 |
| --- | --- | --- | --- |
| wind.mp3 | [Wind blowing in a field in Texas, USA](https://freesound.org/people/felix.blume/sounds/217506/) | felix.blume | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| thunder.mp3 | [Infinite Storm](https://freesound.org/people/digifishmusic/sounds/41739/) | digifishmusic | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| crickets.mp3 | [Crickets Chirping At Night](https://soundbible.com/2083-Crickets-Chirping-At-Night.html) | Lisa Redfern | 公有领域 |

录音经过剪辑、滤波、响度调整和 MP3 转码，播放时首尾交叉淡化。雷声放慢后间隔播放，雨声会叠加从录音里提取的雨滴。篝火用错开时间的同一录音补足底声，仅保留录音原有的爆裂声。白噪音和低鸣由程序合成。
