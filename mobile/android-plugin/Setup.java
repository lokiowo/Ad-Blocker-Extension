package local.lean.contentfilter;
import android.app.Activity;
import android.os.Bundle;
import android.content.*;
import android.widget.*;
import android.view.*;
import java.io.*;
public class Setup extends Activity {
 LinearLayout body;
 int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
 void text(String s,int size){TextView t=new TextView(this);t.setText(s);t.setTextSize(size);t.setTextColor(size>16?0xff132f2a:0xff405c56);t.setPadding(0,dp(10),0,dp(8));t.setLineSpacing(dp(3),1);body.addView(t);}
 void button(String title,View.OnClickListener action){Button b=new Button(this);b.setText(title);b.setTextColor(0xffffffff);b.setBackgroundTintList(android.content.res.ColorStateList.valueOf(0xff126257));b.setOnClickListener(action);body.addView(b);}
 void toast(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 void sendText(String value){getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("轻净",value));toast("已复制，请到浏览器中粘贴");}
 void copy(String asset){try(InputStream in=getAssets().open(asset);ByteArrayOutputStream out=new ByteArrayOutputStream()){transfer(in,out);sendText(out.toString("UTF-8"));}catch(IOException e){toast("读取失败");}}
 void transfer(InputStream in,OutputStream out)throws IOException{byte[] b=new byte[16384];int n;while((n=in.read(b))!=-1)out.write(b,0,n);}
 @Override public void onCreate(Bundle state){
 super.onCreate(state);ScrollView sc=new ScrollView(this);body=new LinearLayout(this);body.setOrientation(LinearLayout.VERTICAL);
 sc.setBackgroundColor(0xfff5faf8);sc.addView(body);body.setPadding(dp(22),dp(20),dp(22),dp(36));
 sc.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(i.getSystemWindowInsetLeft(),i.getSystemWindowInsetTop(),i.getSystemWindowInsetRight(),i.getSystemWindowInsetBottom());return i;});setContentView(sc);
 text("轻净广告过滤",26);text("按浏览器支持的方式选择一项。安装后还需在浏览器中启用。",15);
 text("01   广告过滤列表",19);text("支持 ABP 的浏览器可导入本地文件，或在自定义订阅中粘贴规则地址。订阅由浏览器从 GitHub 获取。",15);
 button("保存规则文件",v->{try{startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("text/plain").putExtra(Intent.EXTRA_TITLE,"Lean-Android-ABP.txt"),1);}catch(ActivityNotFoundException e){toast("系统缺少文件选择器");}});
 button("复制订阅地址",v->sendText("https://raw.githubusercontent.com/lokiowo/Ad-Blocker-Extension/main/mobile/Lean-Android-ABP.txt"));
 text("02   用户脚本",19);text("在浏览器的用户脚本管理中新增脚本，粘贴、保存并启用，然后刷新页面。",15);button("复制用户脚本",v->copy("user.js"));
 text("03   手动书签",19);text("把复制的内容存为书签网址。在目标页面点此书签，换页后需重做。部分浏览器会禁用脚本书签。",15);button("复制书签代码",v->copy("bookmark.txt"));
 text("兼容性",19);text("没有以上入口的浏览器无法使用。三星原生插件接口尚未通过厂商审核。要停用，请在浏览器中删除已导入的规则或脚本。",15);
 }
 @Override protected void onActivityResult(int code,int status,Intent data){
 super.onActivityResult(code,status,data);if(code!=1||status!=RESULT_OK||data==null||data.getData()==null)return;
 new Thread(()->{try{
 try(InputStream in=getAssets().open("filters.txt");OutputStream out=getContentResolver().openOutputStream(data.getData(),"wt")){if(out==null)throw new IOException();transfer(in,out);}
 runOnUiThread(()->toast("已保存，请在浏览器里导入该文件"));
 }catch(Exception e){runOnUiThread(()->toast("保存失败，请重新选择位置"));}}).start();
 }
}
