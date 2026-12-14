package local.lean.check;
import android.app.*;
import android.os.*;
import android.net.Uri;
import android.webkit.*;
import java.io.*;
import java.util.concurrent.*;
import java.security.*;
public class Probe extends Instrumentation {
 WebView w;
 public void onCreate(Bundle args){start();}
 String asset(String name)throws Exception{try(InputStream in=getContext().getAssets().open(name)){return new String(bytes(in),"UTF-8");}}
 byte[] bytes(InputStream in)throws Exception{ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);return out.toByteArray();}
 public void onStart(){Bundle result=new Bundle();try{
 Uri uri=Uri.parse("content://local.lean.contentfilter.contentBlocker.contentProvider/filters.txt");
 for(int i=0;i<2;i++)try(InputStream in=getContext().getContentResolver().openInputStream(uri)){byte[] data=bytes(in);if(!java.util.Arrays.equals(data,asset("filters.txt").getBytes("UTF-8")))throw new Exception("rules differ");result.putInt("ruleBytes",data.length);}
 result.putString("engine",WebView.getCurrentWebViewPackage().versionName);
 runOnMainSync(()->{w=new WebView(getTargetContext());w.getSettings().setJavaScriptEnabled(true);w.getSettings().setBlockNetworkLoads(true);});
 for(String host:new String[]{"www.bilibili.com","comic.tibiu.net","example.org"})for(String file:new String[]{"user.js","bookmark.txt"}){
 CountDownLatch latch=new CountDownLatch(1);String script=asset(file);String key=host+"-"+file;
 runOnMainSync(()->{w.setWebViewClient(new WebViewClient(){public void onPageFinished(WebView v,String url){
 if(file.equals("user.js"))v.evaluateJavascript(script,null);else v.loadUrl(script);
 v.evaluateJavascript("document.body.insertAdjacentHTML('beforeend','<div id=slide_ad>ad</div><div id=promo class=video-page-card-small><a href=https://cm.bilibili.com/a>ad</a></div>')",null); new Handler(Looper.getMainLooper()).postDelayed(()->v.evaluateJavascript("(()=>{return ['slide_ad','chapterSmartAdSlot','normal','banner','promo'].map(x=>getComputedStyle(document.getElementById(x)).display==='none'?0:1).join('')})()",s->{result.putString(key,s);latch.countDown();}),250);
 }});w.loadDataWithBaseURL("https://"+host+"/","<html><body><div id=chapterSmartAdSlot>ad</div><div class=video-page-card-small id=normal>video</div><div id=banner class=ad-banner>ad</div></body></html>","text/html","UTF-8",null);});
 if(!latch.await(20,TimeUnit.SECONDS))throw new Exception("timeout "+key);
 String expected=host.startsWith("www")?"01100":host.startsWith("comic")?"10101":"11101";
 if(!("\""+expected+"\"").equals(result.getString(key)))throw new Exception(key+" expected "+expected);
 }
 runOnMainSync(()->w.destroy());result.putString("outcome","PASS");finish(-1,result);
 }catch(Throwable e){result.putString("failure",android.util.Log.getStackTraceString(e));finish(0,result);}}
}



